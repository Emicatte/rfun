import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db, schema } from "@/server/db";
import { contentPolicy, gameTimeEnabled, gameTimeMode, LEASE_SECONDS, LOAD_TIMEOUT_SECONDS, PAUSE_TIMEOUT_SECONDS, partnerTopUpUrl } from "@/server/game-time/config";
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
});
