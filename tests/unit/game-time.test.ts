import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db, schema } from "@/server/db";
import { contentPolicy, gameTimeEnabled, gameTimeMode, gameTimeState, idlePauseSeconds, IDLE_PAUSE_SECONDS, productionGaps, LEASE_SECONDS, LOAD_TIMEOUT_SECONDS, PAUSE_TIMEOUT_SECONDS, partnerTopUpUrl } from "@/server/game-time/config";
import { convertToSeconds } from "@/server/game-time/conversion";
import { frameGameId, signGrant, withGrant } from "@/server/game-time/grant";
import { creditedSeconds, getBalance, LedgerError, listLedger, postEntry, reconcile } from "@/server/game-time/ledger";
import { getPartner, linkPartnerUser, mockPartnerEvent, partnerEventSchema, processPartnerEvent, verifyPartnerRequest } from "@/server/game-time/partners";
import { GameTimeError, getState, sessionAction, startSession, sweepStale } from "@/server/game-time/sessions";
import { processEvent, startRecharge } from "@/server/recharge/service";
import { signPayload } from "@/server/recharge/contract";
// @ts-expect-error plain ES module shared with the games host
import { checkRequest, gatedGame, verifyGrant } from "../../games-host/grant.mjs";

const T0 = new Date("2026-12-04T12:00:00.000Z");
const at = (s: number) => new Date(T0.getTime() + s * 1000);

let db: Db;
let user: string;
let other: string;
const env = { ...process.env };

async function newUser(db: Db, sub: string) {
  const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: sub }).returning();
  return u!.id;
}

async function credit(seconds: number, key = crypto.randomUUID(), who = user) {
  return postEntry(db, { userId: who, type: "ADMIN_ADJUSTMENT", seconds, source: "test", idempotencyKey: key }, T0);
}

async function books(who = user) {
  const r = await reconcile(db, who);
  expect(r.problems).toEqual([]);
  return r;
}

const mock = () => getPartner("mock", { GAME_TIME_MOCK_PARTNER: "1", NODE_ENV: "test" })!;

beforeEach(async () => {
  db = await createTestDb();
  user = await newUser(db, "alice");
  other = await newUser(db, "bob");
});
afterEach(() => {
  process.env = { ...env };
});

describe("conversion engine (1 USD = 60 s)", () => {
  it.each([
    ["100", 60],
    ["1000", 600],
    ["10000", 6000],
    ["100000", 60000],
    ["1050", 630],
    ["50", 30],
  ])("%s cents → %i s", (minor, secs) => {
    expect(convertToSeconds(minor, "USD")).toMatchObject({ ok: true, seconds: secs, remainder: 0 });
  });

  it("drops fractions of a second deterministically (never rounds up)", () => {
    expect(convertToSeconds("199", "USD")).toMatchObject({ ok: true, seconds: 119, remainder: 40 });
    expect(convertToSeconds(199, "usd")).toMatchObject({ ok: true, seconds: 119 });
  });

  it("refuses null, decimals, negatives, tiny, huge and unsupported currencies", () => {
    expect(convertToSeconds(null, "USD")).toEqual({ ok: false, error: "invalid_amount" });
    expect(convertToSeconds("10.50", "USD")).toEqual({ ok: false, error: "invalid_amount" });
    expect(convertToSeconds(10.5, "USD")).toEqual({ ok: false, error: "invalid_amount" });
    expect(convertToSeconds("-100", "USD")).toEqual({ ok: false, error: "negative_amount" });
    expect(convertToSeconds("0", "USD")).toEqual({ ok: false, error: "amount_too_small" });
    expect(convertToSeconds("1", "USD")).toEqual({ ok: false, error: "amount_too_small" });
    expect(convertToSeconds("10000200", "USD")).toEqual({ ok: false, error: "amount_too_large" });
    expect(convertToSeconds("999999999999999999", "USD")).toEqual({ ok: false, error: "amount_too_large" });
    expect(convertToSeconds("10000", "EUR")).toEqual({ ok: false, error: "unsupported_currency" });
    expect(convertToSeconds("10000", null)).toEqual({ ok: false, error: "unsupported_currency" });
  });
});

describe("ledger", () => {
  it("credits atomically and idempotently, and keeps credited apart from played", async () => {
    expect((await credit(600, "k1")).status).toBe("applied");
    expect((await credit(600, "k1")).status).toBe("duplicate");
    const b = await getBalance(db, user);
    expect(b.availableSeconds).toBe(600);
    expect(b.consumedSeconds).toBe(0);
    expect(await listLedger(db, user)).toHaveLength(1);
    await books();
  });

  it("never lets a removal take the balance below zero (shortfall recorded)", async () => {
    await credit(100);
    const r = await postEntry(db, { userId: user, type: "REVERSAL", seconds: 250, source: "test", idempotencyKey: "rev" }, T0);
    expect(r).toMatchObject({ status: "applied", shortfall: 150 });
    expect((await getBalance(db, user)).availableSeconds).toBe(0);
    expect((await postEntry(db, { userId: user, type: "REFUND", seconds: 5, source: "t", idempotencyKey: "rf" }, T0)).status).toBe("nothing_to_remove");
    await books();
  });

  it("refuses consumption from outside sessions, zero amounts and (by default) promotions", async () => {
    await expect(postEntry(db, { userId: user, type: "GAME_TIME_CONSUMPTION", seconds: -5, source: "x", idempotencyKey: "a" })).rejects.toBeInstanceOf(LedgerError);
    await expect(postEntry(db, { userId: user, type: "PARTNER_CREDIT", seconds: 0, source: "x", idempotencyKey: "b" })).rejects.toBeInstanceOf(LedgerError);
    await expect(postEntry(db, { userId: user, type: "PARTNER_CREDIT", seconds: -5, source: "x", idempotencyKey: "c" })).rejects.toBeInstanceOf(LedgerError);
    await expect(postEntry(db, { userId: user, type: "PROMOTIONAL_CREDIT", seconds: 60, source: "x", idempotencyKey: "d" })).rejects.toThrow("disabled");
    await expect(postEntry(db, { userId: user, type: "LOYALTY_REWARD", seconds: 60, source: "x", idempotencyKey: "e" })).rejects.toThrow("disabled");
    // Separate switches: promotions on does not turn loyalty on.
    process.env.GAME_TIME_PROMOTIONS = "1";
    expect((await postEntry(db, { userId: user, type: "PROMOTIONAL_CREDIT", seconds: 60, source: "x", idempotencyKey: "f" })).status).toBe("applied");
    await expect(postEntry(db, { userId: user, type: "LOYALTY_REWARD", seconds: 60, source: "x", idempotencyKey: "g" })).rejects.toThrow("disabled");
  });

  it("is append-only: no update or delete, but a deleted user's entries stay (unlinked)", async () => {
    await credit(60);
    const why = (e: { cause?: { message?: string } }) => String(e.cause?.message);
    expect(why(await db.execute(sql`update game_time_ledger set amount_seconds = 999999`).catch((e) => e))).toMatch(/append-only/);
    expect(why(await db.execute(sql`delete from game_time_ledger`).catch((e) => e))).toMatch(/append-only/);
    await db.delete(schema.users).where(eq(schema.users.id, user));
    const rows = await db.select().from(schema.gameTimeLedger);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBeNull();
    expect(rows[0]!.amountSeconds).toBe(60);
  });
});

describe("sessions (server clock, controllable)", () => {
  /** Plays from `from` for `secs` seconds with a heartbeat every 10 s, then ends. */
  async function play(game: string, from: number, secs: number) {
    const s = await startSession(db, { userId: user, game }, at(from));
    await sessionAction(db, user, s.id, "ready", at(from));
    let t = from;
    while (t + 10 <= from + secs) {
      t += 10;
      await sessionAction(db, user, s.id, "heartbeat", at(t));
    }
    return sessionAction(db, user, s.id, "end", at(from + secs));
  }

  it("100 min, play 20m35s then 10m: 79m25s then 69m25s left; unused time stays", async () => {
    await credit(6000);
    const first = await play("tile-match", 0, 20 * 60 + 35);
    expect(first).toMatchObject({ status: "completed", consumedSeconds: 1235 });
    expect((await getBalance(db, user)).availableSeconds).toBe(79 * 60 + 25);
    await books();
    await play("knife-hit", 5000, 600);
    const b = await getBalance(db, user);
    expect(b.availableSeconds).toBe(69 * 60 + 25);
    expect(b.consumedSeconds).toBe(1835);
    expect(creditedSeconds(b)).toBe(0); // admin adjustments are not credits by source
    await books();
    const ledger = await listLedger(db, user);
    expect(ledger.filter((e) => e.type === "GAME_TIME_CONSUMPTION").map((e) => e.amountSeconds).sort()).toEqual([-1235, -600]);
  });

  it("charges nothing while browsing or loading; charging starts at ready", async () => {
    await credit(600);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    expect(s.status).toBe("pending");
    expect((await getBalance(db, user)).availableSeconds).toBe(600);
    const r = await sessionAction(db, user, s.id, "ready", at(200)); // 200 s of loading
    expect(r.status).toBe("active");
    expect(r.leaseRemainingMs).toBe(LEASE_SECONDS * 1000);
    const end = await sessionAction(db, user, s.id, "end", at(212));
    expect(end.consumedSeconds).toBe(12);
    expect((await getBalance(db, user)).availableSeconds).toBe(588);
    await books();
  });

  it("a game that never gets ready is closed after the load timeout, uncharged", async () => {
    await credit(600);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    const st = await getState(db, user, at(LOAD_TIMEOUT_SECONDS + 1));
    expect(st.session).toBeNull();
    const [row] = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, s.id));
    expect(row).toMatchObject({ status: "expired", endReason: "load_timeout", consumedSeconds: 0 });
    expect(st.availableSeconds).toBe(600);
    await books();
  });

  it("does not round: odd intervals charge whole elapsed seconds only, carrying the remainder", async () => {
    await credit(600);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    for (let i = 1; i <= 7; i++) await sessionAction(db, user, s.id, "heartbeat", at(i * 10.7)); // 74.9 s
    const end = await sessionAction(db, user, s.id, "end", at(74.9));
    expect(end.consumedSeconds).toBe(74);
    await books();
  });

  it("duplicate and repeated heartbeats never double-charge", async () => {
    await credit(600);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    await sessionAction(db, user, s.id, "heartbeat", at(10));
    await sessionAction(db, user, s.id, "heartbeat", at(10));
    await sessionAction(db, user, s.id, "heartbeat", at(10.4));
    await Promise.all([sessionAction(db, user, s.id, "heartbeat", at(15)), sessionAction(db, user, s.id, "heartbeat", at(15))]);
    const end = await sessionAction(db, user, s.id, "end", at(15));
    expect(end.consumedSeconds).toBe(15);
    await books();
  });

  it("a lease that ends with the balance at zero is reported as out of time", async () => {
    await credit(10); // less than one lease (15 s)
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    const late = await sessionAction(db, user, s.id, "heartbeat", at(60));
    expect(late).toMatchObject({ status: "insufficient_credits", endReason: "no_time", consumedSeconds: 10 });
    await books();
  });

  it("missed heartbeats: the session expires at the end of its lease and a late heartbeat cannot revive it", async () => {
    await credit(600);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    await sessionAction(db, user, s.id, "heartbeat", at(10)); // lease until 10 + 15 = 25
    const late = await sessionAction(db, user, s.id, "heartbeat", at(95));
    expect(late).toMatchObject({ status: "expired", endReason: "heartbeat_timeout", consumedSeconds: 25, leaseRemainingMs: 0 });
    expect((await getBalance(db, user)).availableSeconds).toBe(575);
    await books();
  });

  it("with 5 s left, authorizes exactly 5 s and then stops", async () => {
    await credit(5);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    const r = await sessionAction(db, user, s.id, "ready", at(0));
    expect(r).toMatchObject({ status: "active", leaseRemainingMs: 5000, remainingMs: 5000 });
    const hb = await sessionAction(db, user, s.id, "heartbeat", at(5));
    expect(hb).toMatchObject({ status: "insufficient_credits", consumedSeconds: 5, remainingMs: 0 });
    expect((await getBalance(db, user)).availableSeconds).toBe(0);
    await books();
  });

  it("runs out mid-game: exactly the balance is consumed, never more", async () => {
    await credit(45);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    const states = [];
    for (const t of [10, 20, 30, 40, 45, 50]) states.push((await sessionAction(db, user, s.id, "heartbeat", at(t))).status);
    expect(states).toEqual(["active", "active", "active", "active", "insufficient_credits", "insufficient_credits"]);
    const [row] = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, s.id));
    expect(row!.consumedSeconds).toBe(45);
    expect((await getBalance(db, user)).availableSeconds).toBe(0);
    await books();
  });

  it("refuses to start with no time, and allows it again once time arrives (no auto-start)", async () => {
    await expect(startSession(db, { userId: user, game: "g" }, at(0))).rejects.toMatchObject({ code: "no_time" });
    expect(await db.select().from(schema.gameSessions)).toHaveLength(0);
    await credit(60);
    expect((await getState(db, user, at(1))).session).toBeNull(); // nothing started by itself
    expect((await startSession(db, { userId: user, game: "g" }, at(2))).status).toBe("pending");
  });

  it("one open session per user; the same tab may replace its own", async () => {
    await credit(600);
    const a = await startSession(db, { userId: user, game: "g1" }, at(0));
    await sessionAction(db, user, a.id, "ready", at(0));
    const err = await startSession(db, { userId: user, game: "g2" }, at(5)).catch((e) => e);
    expect(err).toBeInstanceOf(GameTimeError);
    expect(err).toMatchObject({ code: "session_active", session: { id: a.id, game: "g1" } });
    const b = await startSession(db, { userId: user, game: "g2", replace: a.id }, at(7));
    expect(b.status).toBe("pending");
    const [old] = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, a.id));
    expect(old).toMatchObject({ status: "completed", endReason: "replaced", consumedSeconds: 7 });
    // Another user is not affected.
    await credit(60, undefined, other);
    expect((await startSession(db, { userId: other, game: "g1" }, at(8))).status).toBe("pending");
    await books();
    await books(other);
  });

  it("a user cannot touch another user's session (same answer as a missing one)", async () => {
    await credit(600);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await expect(sessionAction(db, other, s.id, "end", at(1))).rejects.toMatchObject({ code: "not_found" });
    await expect(sessionAction(db, user, crypto.randomUUID(), "end", at(1))).rejects.toMatchObject({ code: "not_found" });
  });

  it("pause stops charging and holds nothing; resume needs time; long pauses close", async () => {
    await credit(600);
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    const p = await sessionAction(db, user, s.id, "pause", at(12.5));
    expect(p).toMatchObject({ status: "paused", consumedSeconds: 12, remainingMs: 588_000 });
    expect((await getBalance(db, user)).reservedSeconds).toBe(12);
    await books();
    const r = await sessionAction(db, user, s.id, "resume", at(500)); // paused ~8 minutes: free
    expect(r.status).toBe("active");
    await sessionAction(db, user, s.id, "heartbeat", at(510));
    await sessionAction(db, user, s.id, "pause", at(515));
    const st = await getState(db, user, at(515 + PAUSE_TIMEOUT_SECONDS + 1));
    expect(st.session).toBeNull();
    const [row] = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, s.id));
    expect(row).toMatchObject({ status: "expired", endReason: "pause_timeout", consumedSeconds: 27 });
    expect(st.availableSeconds).toBe(573);
    await books();
  });

  it("the sweep closes abandoned sessions of every user", async () => {
    await credit(600);
    await credit(600, undefined, other);
    const a = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, a.id, "ready", at(0));
    await startSession(db, { userId: other, game: "g" }, at(0));
    expect(await sweepStale(db, at(LOAD_TIMEOUT_SECONDS + 5))).toBe(2);
    expect((await getBalance(db, user)).availableSeconds).toBe(600 - LEASE_SECONDS);
    expect((await getBalance(db, other)).availableSeconds).toBe(600);
    await books();
    await books(other);
  });
});

describe("partner credits (mock adapter, real pipeline)", () => {
  it("credits a linked user once; unmapped users are kept and retried after linking", async () => {
    const p = mock();
    const ev = mockPartnerEvent({ externalUserId: "ext-1", amountMinor: "1000", externalTransactionId: "tx-1" });
    expect(await processPartnerEvent(db, p, ev.event, ev.raw, T0)).toMatchObject({ result: "unmapped" });
    await linkPartnerUser(db, { partnerId: "mock", externalUserId: "ext-1", userId: user, verifiedVia: "test" });
    expect(await processPartnerEvent(db, p, ev.event, ev.raw, T0)).toMatchObject({ result: "credited", seconds: 600 });
    expect(await processPartnerEvent(db, p, ev.event, ev.raw, T0)).toMatchObject({ result: "duplicate" });
    const b = await getBalance(db, user);
    expect(b).toMatchObject({ availableSeconds: 600, partnerSeconds: 600, consumedSeconds: 0 });
    await books();
  });

  it("reverses only what was credited, never below zero; out-of-order reversal blocks the late credit", async () => {
    const p = mock();
    await linkPartnerUser(db, { partnerId: "mock", externalUserId: "ext-1", userId: user, verifiedVia: "test" });
    const c = mockPartnerEvent({ externalUserId: "ext-1", amountMinor: "200", externalTransactionId: "tx-2" });
    await processPartnerEvent(db, p, c.event, c.raw, T0); // 120 s
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    for (let t = 10; t < 100; t += 10) await sessionAction(db, user, s.id, "heartbeat", at(t));
    await sessionAction(db, user, s.id, "end", at(100)); // 20 s left
    const r = mockPartnerEvent({ externalUserId: "ext-1", amountMinor: "200", externalTransactionId: "tx-2", kind: "reversal" });
    expect(await processPartnerEvent(db, p, r.event, r.raw, T0)).toMatchObject({ result: "reversed", seconds: 20, reason: "shortfall_100" });
    expect((await getBalance(db, user)).availableSeconds).toBe(0);
    await books();

    const early = mockPartnerEvent({ externalUserId: "ext-1", amountMinor: "500", externalTransactionId: "tx-3", kind: "reversal" });
    expect(await processPartnerEvent(db, p, early.event, early.raw, T0)).toMatchObject({ result: "orphan_reversal" });
    const late = mockPartnerEvent({ externalUserId: "ext-1", amountMinor: "500", externalTransactionId: "tx-3" });
    expect(await processPartnerEvent(db, p, late.event, late.raw, T0)).toMatchObject({ result: "ignored", reason: "already_reversed" });
    expect((await getBalance(db, user)).availableSeconds).toBe(0);
  });

  it("rejects unsupported currencies and mismatched partners without converting", async () => {
    const p = mock();
    await linkPartnerUser(db, { partnerId: "mock", externalUserId: "ext-1", userId: user, verifiedVia: "test" });
    const eur = mockPartnerEvent({ externalUserId: "ext-1", amountMinor: "1000", currency: "EUR" });
    expect(await processPartnerEvent(db, p, eur.event, eur.raw, T0)).toMatchObject({ result: "rejected", reason: "unsupported_currency" });
    expect(await processPartnerEvent(db, { ...p, id: "other" }, eur.event, eur.raw, T0)).toMatchObject({ result: "rejected", reason: "partner_mismatch" });
    expect((await getBalance(db, user)).availableSeconds).toBe(0);
  });

  it("verifies HMAC and timestamp (replays outside ±300 s refused)", () => {
    const p = mock();
    const now = 1_800_000_000;
    const ev = mockPartnerEvent({ externalUserId: "x", amountMinor: "100" }, now);
    expect(verifyPartnerRequest(p, ev.raw, ev.signature, now).ok).toBe(true);
    expect(verifyPartnerRequest(p, ev.raw + " ", ev.signature, now)).toMatchObject({ ok: false, reason: "mismatch" });
    expect(verifyPartnerRequest(p, ev.raw, ev.signature, now + 301)).toMatchObject({ ok: false, reason: "stale" });
    expect(verifyPartnerRequest(p, ev.raw, signPayload("x".repeat(40), ev.raw, now), now)).toMatchObject({ ok: false });
    expect(verifyPartnerRequest(p, ev.raw, null, now)).toMatchObject({ ok: false, reason: "missing" });
    expect(partnerEventSchema.safeParse({ ...ev.event, amountMinor: "10.5" }).success).toBe(false);
  });

  it("partners are off by default; the mock never works in production", () => {
    expect(getPartner("mock", {})).toBeNull();
    expect(getPartner("mock", { GAME_TIME_MOCK_PARTNER: "1", NODE_ENV: "production" })).toBeNull();
    const secret = "s".repeat(40);
    expect(getPartner("acme", { GAME_TIME_PARTNERS: "acme", GAME_TIME_PARTNER_ACME_SECRET: secret })).toBeNull();
    expect(getPartner("acme", { GAME_TIME_PARTNER_CREDITS: "1", GAME_TIME_PARTNERS: "acme", GAME_TIME_PARTNER_ACME_SECRET: "short" })).toBeNull();
    expect(getPartner("acme", { GAME_TIME_PARTNER_CREDITS: "1", GAME_TIME_PARTNERS: "acme", GAME_TIME_PARTNER_ACME_SECRET: secret })).toMatchObject({ id: "acme", test: false });
    expect(getPartner("beta", { GAME_TIME_PARTNER_CREDITS: "1", GAME_TIME_PARTNERS: "acme", GAME_TIME_PARTNER_BETA_SECRET: secret })).toBeNull();
    expect(partnerTopUpUrl({ GAME_TIME_PARTNER_TOPUP_URL: "https://p.example/top-up" })).toBeNull();
    expect(partnerTopUpUrl({ GAME_TIME_PARTNER_CREDITS: "1", GAME_TIME_PARTNER_TOPUP_URL: "http://p.example" })).toBeNull();
  });
});

describe("direct purchases reuse the recharge pipeline (test package, sandbox only)", () => {
  it("credits only after the verified success event and takes it back on refund", async () => {
    const seeded = await createTestDb({ seed: true });
    const u = await newUser(seeded, "carol");
    const pkg = { id: "test-gt-10", label: "TEST · 10 min", entitlement: { kind: "game_time" as const, seconds: 600 }, price: { amountMinor: 1000, currency: "USD" }, test: true };
    await seeded.update(schema.products).set({ rechargePackages: [pkg] }).where(eq(schema.products.slug, "ring-shift"));
    const provider = { name: "sandbox", isTest: true, createSession: async () => ({ providerSessionId: "s", redirectUrl: "/x" }) };
    const { reference } = await startRecharge(seeded, provider, { userId: u, productSlug: "ring-shift", packageId: pkg.id, origin: "http://x" });
    expect((await getBalance(seeded, u)).availableSeconds).toBe(0); // starting a payment gives nothing
    const ev = (type: string, id: string) => ({ id, type, created: 1, data: { reference, providerTransactionId: "pt", amountMinor: 1000, currency: "USD" } }) as never;
    expect(await processEvent(seeded, "sandbox", ev("recharge.succeeded", "evt-000001"), "{}")).toBe("applied");
    expect(await processEvent(seeded, "sandbox", ev("recharge.succeeded", "evt-000001"), "{}")).toBe("duplicate");
    expect(await getBalance(seeded, u)).toMatchObject({ availableSeconds: 600, purchasedSeconds: 600 });
    expect(await processEvent(seeded, "sandbox", ev("recharge.refunded", "evt-000002"), "{}")).toBe("applied");
    expect(await getBalance(seeded, u)).toMatchObject({ availableSeconds: 0, revokedSeconds: 600 });
    expect((await reconcile(seeded, u)).problems).toEqual([]);
  });
});

describe("game time fails closed when it is switched on but cannot run", () => {
  const ready = {
    NODE_ENV: "production",
    GAME_TIME: "on",
    DATABASE_URL: "postgres://staging.invalid/gt",
    OIDC_ISSUER: "https://id.invalid",
    OIDC_CLIENT_ID: "rfun",
    OIDC_CLIENT_SECRET: "x",
    GAME_GRANT_SECRET: "g".repeat(32),
  };
  it("off only when switched off explicitly (unset, empty, off, false, 0): today's behaviour", () => {
    for (const v of [undefined, "", "off", "OFF", " false ", "0"]) {
      expect(gameTimeMode({ GAME_TIME: v })).toBe("off");
      expect(gameTimeState("1", { GAME_TIME: v })).toBe("off");
    }
  });
  it("a value that is neither off nor on is invalid: metered titles closed, not free", () => {
    for (const v of ["true", "1", "yes", "onn", "enabled"]) {
      expect(gameTimeMode({ GAME_TIME: v })).toBe("invalid");
      expect(gameTimeState(undefined, { GAME_TIME: v })).toBe("unavailable");
      expect(gameTimeEnabled(undefined, { GAME_TIME: v })).toBe(false);
    }
    expect(gameTimeState("1", { GAME_TIME: "opt-in", NODE_ENV: "production" })).toBe("unavailable");
    expect(gameTimeState(undefined, { GAME_TIME: " On " })).toBe("on");
  });
  it("production needs database, sign-in and grant secret; it names what is missing, never values", () => {
    expect(productionGaps(ready)).toEqual([]);
    expect(productionGaps({ ...ready, DATABASE_URL: undefined })).toEqual(["DATABASE_URL"]);
    expect(productionGaps({ ...ready, OIDC_CLIENT_SECRET: undefined })).toEqual(["OIDC_ISSUER/OIDC_CLIENT_ID/OIDC_CLIENT_SECRET"]);
    expect(productionGaps({ ...ready, GAME_GRANT_SECRET: "short" })).toEqual(["GAME_GRANT_SECRET"]);
    expect(productionGaps({ NODE_ENV: "production", GAME_TIME: "on" })).toHaveLength(3);
    expect(JSON.stringify(productionGaps({ ...ready, GAME_GRANT_SECRET: "short" }))).not.toContain("short");
    expect(productionGaps({ NODE_ENV: "development" })).toEqual([]); // local PGlite and the dev IdP are fine
  });
});

describe("flags, metering and play grants", () => {
  it("is off unless switched on; opt-in is refused in production", () => {
    expect(gameTimeMode({})).toBe("off");
    expect(gameTimeEnabled(undefined, { GAME_TIME: "on" })).toBe(true);
    expect(gameTimeEnabled(undefined, { GAME_TIME: "opt-in", NODE_ENV: "development" })).toBe(false);
    expect(gameTimeEnabled("1", { GAME_TIME: "opt-in", NODE_ENV: "development" })).toBe(true);
    expect(gameTimeEnabled("1", { GAME_TIME: "opt-in", NODE_ENV: "production" })).toBe(false);
    expect(contentPolicy({ slug: "tile-match", type: "game", launchMode: "frame" }, {})).toBe("METERED");
    expect(contentPolicy({ slug: "ring-shift", type: "game", launchMode: "embed" }, {})).toBe("METERED");
    expect(contentPolicy({ slug: "scrapline", type: "game", launchMode: "redirect" }, {})).toBe("FREE");
    expect(contentPolicy({ slug: "rfun", type: "ai-tool", launchMode: "redirect" }, {})).toBe("FREE");
    // Overrides; METERED on a title that cannot be metered is refused, not silently free.
    expect(contentPolicy({ slug: "tile-match", type: "game", launchMode: "frame" }, { GAME_TIME_POLICY: "tile-match:FREE" })).toBe("FREE");
    expect(contentPolicy({ slug: "tile-match", type: "game", launchMode: "frame" }, { GAME_TIME_POLICY: "x:FREE, tile-match:DISABLED" })).toBe("DISABLED");
    expect(contentPolicy({ slug: "scrapline", type: "game", launchMode: "redirect" }, { GAME_TIME_POLICY: "scrapline:METERED" })).toBe("DISABLED");
    expect(contentPolicy({ slug: "tile-match", type: "game", launchMode: "frame" }, { GAME_TIME_POLICY: "tile-match:bogus" })).toBe("METERED");
  });

  it("grants signed by the portal verify on the games host, for one game, for a short time", async () => {
    const secret = "g".repeat(40);
    const g = signGrant({ sessionId: "sid-1", game: "tile-match" }, secret, new Date(1_800_000_000_000));
    expect(await verifyGrant(g, "tile-match", secret, 1_800_000_100)).toEqual({ ok: true, session: "sid-1" });
    expect(await verifyGrant(g, "knife-hit", secret, 1_800_000_100)).toMatchObject({ ok: false, reason: "game" });
    expect(await verifyGrant(g, "tile-match", secret, 1_800_000_301)).toMatchObject({ ok: false, reason: "expired" });
    expect(await verifyGrant(g, "tile-match", "h".repeat(40), 1_800_000_100)).toMatchObject({ ok: false, reason: "signature" });
    const [p, s] = g.split(".");
    const forged = Buffer.from(JSON.stringify({ v: 1, s: "sid-1", g: "tile-match", e: 9_999_999_999 })).toString("base64url");
    expect(await verifyGrant(`${forged}.${s}`, "tile-match", secret, 1_800_000_100)).toMatchObject({ ok: false, reason: "signature" });
    expect(await verifyGrant(`${p}`, "tile-match", secret)).toMatchObject({ ok: false });
    expect(frameGameId("http://localhost:3400/player.html?game=tile-match")).toBe("tile-match");
    expect(frameGameId("http://localhost:3400/player.html?game=../x")).toBeNull();
    expect(withGrant("http://h/player.html?game=a", "x.y")).toBe("http://h/player.html?game=a&grant=x.y");
  });

  it("the games host gates only engine files, and only when configured", async () => {
    expect(gatedGame("/tile-match/Build/Tile%20Match.framework.js.br")).toBe("tile-match");
    expect(gatedGame("/park-inc/Build/Park%20Inc.framework.js.unityweb")).toBe("park-inc");
    expect(gatedGame("/tile-match/Build/Tile%20Match.data.br")).toBeNull();
    expect(gatedGame("/player.js")).toBeNull();
    const secret = "g".repeat(40);
    const url = (q = "") => new URL(`http://h/tile-match/Build/T.framework.js.br${q}`);
    expect(await checkRequest(url(), {})).toBeNull();
    expect(await checkRequest(url(), { GAME_GRANT_SECRET: secret })).toBeNull();
    expect(await checkRequest(url(), { GAME_GRANT_SECRET: secret, GAME_GRANT_REQUIRED: "1" })).toEqual({ status: 403, reason: "missing" });
    expect(await checkRequest(url("?grant=bad.sig"), { GAME_GRANT_SECRET: secret })).toMatchObject({ status: 403 });
    const g = signGrant({ sessionId: "s", game: "tile-match" }, secret);
    expect(await checkRequest(url(`?grant=${encodeURIComponent(g)}`), { GAME_GRANT_SECRET: secret, GAME_GRANT_REQUIRED: "1" })).toBeNull();
  });

  it("the games host fails closed when grants are required but the secret is missing or too short", async () => {
    const url = (q = "") => new URL(`http://h/tile-match/Build/T.framework.js.br${q}`);
    const g = signGrant({ sessionId: "s", game: "tile-match" }, "g".repeat(40));
    for (const secret of [undefined, "", "short-secret"]) {
      const detail = secret ? "short" : "unset";
      expect(await checkRequest(url(), { GAME_GRANT_SECRET: secret, GAME_GRANT_REQUIRED: "1" })).toEqual({ status: 503, reason: "misconfigured", secret: detail });
      // Even a grant that would be valid with the right secret is refused: nothing to check it against.
      expect(await checkRequest(url(`?grant=${encodeURIComponent(g)}`), { GAME_GRANT_SECRET: secret, GAME_GRANT_REQUIRED: "1" })).toEqual({ status: 503, reason: "misconfigured", secret: detail });
      // Other files are not gated, and without GAME_GRANT_REQUIRED nothing changes from today.
      expect(await checkRequest(new URL("http://h/tile-match/Build/T.data.br"), { GAME_GRANT_SECRET: secret, GAME_GRANT_REQUIRED: "1" })).toBeNull();
      expect(await checkRequest(url(), { GAME_GRANT_SECRET: secret })).toBeNull();
    }
    // A secret that differs from the portal's: every grant fails its signature (403), so no build starts.
    expect(await checkRequest(url(`?grant=${encodeURIComponent(g)}`), { GAME_GRANT_SECRET: "h".repeat(40), GAME_GRANT_REQUIRED: "1" })).toEqual({ status: 403, reason: "signature" });
    expect(gatedGame("/tile-match/Build/%E0%A4%A.framework.js")).toBeNull(); // malformed escape: no throw
  });
});

describe("reversals and shortfalls: what happens today (no debt, no recovery)", () => {
  // The owner's example: 100 minutes credited, 80 played, the credit reversed, a new credit later.
  it("100 min credited, 80 played, credit reversed: 20 min taken, 80 recorded as shortfall; a later credit is untouched", async () => {
    const p = mock();
    await linkPartnerUser(db, { partnerId: "mock", externalUserId: "ext-r", userId: user, verifiedVia: "test" });
    const c = mockPartnerEvent({ externalUserId: "ext-r", amountMinor: "10000", externalTransactionId: "dep-100" }); // $100.00
    expect(await processPartnerEvent(db, p, c.event, c.raw, T0)).toMatchObject({ result: "credited", seconds: 6000 });
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0));
    for (let t = 10; t <= 4800; t += 10) await sessionAction(db, user, s.id, "heartbeat", at(t));
    expect((await sessionAction(db, user, s.id, "end", at(4800))).consumedSeconds).toBe(4800); // 80 min played

    const r = mockPartnerEvent({ externalUserId: "ext-r", amountMinor: "10000", externalTransactionId: "dep-100", kind: "reversal" });
    expect(await processPartnerEvent(db, p, r.event, r.raw, at(5000))).toMatchObject({ result: "reversed", seconds: 1200, reason: "shortfall_4800" });
    let b = await getBalance(db, user);
    // The per-source total keeps what was credited; what was taken back is counted as revoked.
    expect(b).toMatchObject({ availableSeconds: 0, partnerSeconds: 6000, revokedSeconds: 1200, consumedSeconds: 4800 });
    const [rev] = (await listLedger(db, user)).filter((e) => e.type === "REVERSAL");
    expect(rev).toMatchObject({ amountSeconds: -1200, metadata: expect.objectContaining({ shortfallSeconds: 4800 }) });

    // The same reversal again: nothing changes.
    expect(await processPartnerEvent(db, p, r.event, r.raw, at(5001))).toMatchObject({ result: "duplicate" });
    // A partial reversal (different amount) is refused, not guessed.
    const partial = mockPartnerEvent({ externalUserId: "ext-r", amountMinor: "5000", externalTransactionId: "dep-100", kind: "reversal" });
    expect(await processPartnerEvent(db, p, partial.event, partial.raw, at(5002))).toMatchObject({ result: "duplicate" });
    const partial2 = mockPartnerEvent({ externalUserId: "ext-r", amountMinor: "100", externalTransactionId: "dep-7", kind: "reversal" });
    const c7 = mockPartnerEvent({ externalUserId: "ext-r", amountMinor: "500", externalTransactionId: "dep-7" });
    expect(await processPartnerEvent(db, p, c7.event, c7.raw, at(5003))).toMatchObject({ result: "credited", seconds: 300 });
    expect(await processPartnerEvent(db, p, partial2.event, partial2.raw, at(5004))).toMatchObject({ result: "rejected", reason: "amount_mismatch" });
    // Today a rejected reversal also blocks a corrected one with the same transaction id (it is a
    // duplicate): correcting it is a manual adjustment until the partner contract says otherwise.
    const full7 = mockPartnerEvent({ externalUserId: "ext-r", amountMinor: "500", externalTransactionId: "dep-7", kind: "reversal" });
    expect(await processPartnerEvent(db, p, full7.event, full7.raw, at(5005))).toMatchObject({ result: "duplicate" });

    // A later credit is available in full: the earlier shortfall is not recovered from it.
    b = await getBalance(db, user);
    expect(b.availableSeconds).toBe(300);
    await books();
  });

  it("a reversal while a game runs cannot take the running lease; its unused part returns to the player at the end", async () => {
    await credit(100, "small");
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0)); // 15 s reserved, 85 available
    const r = await postEntry(db, { userId: user, type: "REVERSAL", seconds: 100, source: "t", idempotencyKey: "rev-live" }, at(2));
    expect(r).toMatchObject({ status: "applied", shortfall: 15 });
    const end = await sessionAction(db, user, s.id, "end", at(5));
    expect(end.consumedSeconds).toBe(5);
    // 10 of the 15 reserved seconds were not played and go back to the balance: today the reversal
    // does not follow them (its shortfall of 15 s stays recorded on the reversal entry).
    expect((await getBalance(db, user)).availableSeconds).toBe(10);
    await books();
  });

  it("with time from another credit, the same reversal is taken in full and nothing of it is kept", async () => {
    // Seconds are not tagged with the credit they came from: the balance is one pool. A reversal
    // takes what is available; only what is held by the running lease is out of its reach.
    await credit(100, "partner-like");
    await credit(300, "other-source");
    const s = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, s.id, "ready", at(0)); // 15 s reserved, 385 available
    const r = await postEntry(db, { userId: user, type: "REVERSAL", seconds: 100, source: "t", idempotencyKey: "rev-covered" }, at(2));
    expect(r).toMatchObject({ status: "applied", shortfall: 0 });
    const end = await sessionAction(db, user, s.id, "end", at(5));
    expect(end.consumedSeconds).toBe(5);
    // 400 credited − 100 reversed − 5 played = 295: the 10 unused reserved seconds return and are
    // simply part of the other credit's time.
    expect((await getBalance(db, user)).availableSeconds).toBe(295);
    await books();
  });

  it("what a reversal during a game can leave to the player: at most the unplayed part of one lease", async () => {
    // Played after the reversal p (0..15 s) of a 15 s lease: kept = 15 − p, never more, and only
    // when no other time covers the reversal (previous tests). The rest is the recorded shortfall.
    for (const [i, played] of [0, 5, 15].entries()) {
      const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: `rev-lease-${i}` }).returning();
      await postEntry(db, { userId: u!.id, type: "ADMIN_ADJUSTMENT", seconds: 100, source: "t", idempotencyKey: `rl-${i}` }, at(0));
      const s = await startSession(db, { userId: u!.id, game: "g" }, at(0));
      await sessionAction(db, u!.id, s.id, "ready", at(0));
      await postEntry(db, { userId: u!.id, type: "REVERSAL", seconds: 100, source: "t", idempotencyKey: `rl-rev-${i}` }, at(0));
      await sessionAction(db, u!.id, s.id, played === 15 ? "heartbeat" : "end", at(played));
      await getState(db, u!.id, at(100));
      expect((await getBalance(db, u!.id)).availableSeconds).toBe(15 - played);
      expect((await reconcile(db, u!.id)).problems).toEqual([]);
    }
  });
});

describe("lease comparison in staging (12 s vs 15 s)", () => {
  it("only a non-production deployment can try 12 s, and only 12 s", async () => {
    const { leaseSeconds } = await import("@/server/game-time/config");
    expect(leaseSeconds({})).toBe(15);
    expect(leaseSeconds({ VERCEL_ENV: "preview", NODE_ENV: "production", GAME_TIME_LEASE_SECONDS: "12" })).toBe(12);
    expect(leaseSeconds({ NODE_ENV: "development", GAME_TIME_LEASE_SECONDS: "12" })).toBe(12);
    expect(leaseSeconds({ VERCEL_ENV: "production", NODE_ENV: "production", GAME_TIME_LEASE_SECONDS: "12" })).toBe(15);
    expect(leaseSeconds({ NODE_ENV: "production", GAME_TIME_LEASE_SECONDS: "12" })).toBe(15);
    expect(leaseSeconds({ VERCEL_ENV: "preview", GAME_TIME_LEASE_SECONDS: "5" })).toBe(15);
    expect(leaseSeconds({ VERCEL_ENV: "preview", GAME_TIME_LEASE_SECONDS: "60" })).toBe(15);
  });
});

describe("idle pause", () => {
  it("pauses a game nobody plays after a minute; the setting takes whole seconds from 10 to 600 only", () => {
    expect(IDLE_PAUSE_SECONDS).toBe(60);
    expect(idlePauseSeconds({})).toBe(60);
    expect(idlePauseSeconds({ GAME_TIME_IDLE_SECONDS: "45" })).toBe(45);
    for (const bad of ["0", "5", "601", "30.5", "abc", "-60", ""]) expect(idlePauseSeconds({ GAME_TIME_IDLE_SECONDS: bad }), bad).toBe(60);
  });
});
