import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db, schema } from "@/server/db";
import { LEASE_SECONDS } from "@/server/game-time/config";
import { getBalance, postEntry, reconcile } from "@/server/game-time/ledger";
import { getState, sessionAction, startSession, sweepStale } from "@/server/game-time/sessions";

/**
 * The billing scenarios of the production review, on the server clock (controllable here).
 * "played" = the time the game really ran; "charged" = what the ledger records. Each test states
 * the difference it allows and why.
 */
const T0 = new Date("2026-12-05T10:00:00.000Z");
const at = (s: number) => new Date(T0.getTime() + s * 1000);

let db: Db;
let user: string;

beforeEach(async () => {
  db = await createTestDb();
  const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "s" }).returning();
  user = u!.id;
  await postEntry(db, { userId: user, type: "ADMIN_ADJUSTMENT", seconds: 3600, source: "test", idempotencyKey: "seed" }, T0);
});

async function active(at0 = 0) {
  const s = await startSession(db, { userId: user, game: "g" }, at(at0));
  await sessionAction(db, user, s.id, "ready", at(at0));
  return s.id;
}
const consumed = async (id: string) => (await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, id)))[0]!.consumedSeconds;
const books = async () => expect((await reconcile(db, user)).problems).toEqual([]);

describe("closing the page", () => {
  it.each([1, 5, 10, 15, 29])("with the end signal, %i s after the last heartbeat: charged exactly what was played", async (secs) => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    const end = await sessionAction(db, user, id, "end", at(10 + secs));
    // A heartbeat every 10 s keeps the lease ahead; without later heartbeats the lease (15 s)
    // caps what an end can charge: a page that kept running without heartbeats is frozen by the
    // player at the end of its lease, so 29 s after a heartbeat only 15 s of it can be charged.
    expect(end.consumedSeconds).toBe(10 + Math.min(secs, LEASE_SECONDS));
    await books();
  });

  it.each([0, 1, 5, 10, 14])("without the end signal (crash), %i s after a heartbeat: at most one lease is charged unplayed", async (played) => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    // The page dies `played` seconds after the heartbeat; the session is found abandoned later.
    await getState(db, user, at(200));
    const charged = (await consumed(id)) - 10;
    expect(charged).toBe(LEASE_SECONDS); // charged up to the end of the lease
    expect(charged - played).toBeLessThanOrEqual(LEASE_SECONDS); // overbilling bound
    await books();
  });

  it("lost connection: the player freezes the game at the end of the lease, which is what is charged", async () => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    // No heartbeat gets through after 10 s; the player stops the game at 25 s (lease end).
    const back = await sessionAction(db, user, id, "heartbeat", at(70));
    expect(back).toMatchObject({ status: "expired", consumedSeconds: 25 });
    await books();
  });

  it("the computer sleeps mid-game: same as a lost connection (charged to the lease end, not the sleep)", async () => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    const wake = await sessionAction(db, user, id, "heartbeat", at(3 * 3600));
    expect(wake).toMatchObject({ status: "expired", consumedSeconds: 25 });
    expect((await getBalance(db, user)).availableSeconds).toBe(3600 - 25);
  });
});

describe("heartbeats", () => {
  it("twice at the same instant, late, and with an earlier server time: never charged twice or negative", async () => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    await sessionAction(db, user, id, "heartbeat", at(10)); // duplicate
    await sessionAction(db, user, id, "heartbeat", at(9)); // out of order (earlier time): charges nothing
    await sessionAction(db, user, id, "heartbeat", at(24)); // late but inside the lease (ends at 25)
    const end = await sessionAction(db, user, id, "end", at(24.5));
    expect(end.consumedSeconds).toBe(24);
    await books();
  });

  it("a heartbeat on a closed session does not renew it", async () => {
    const id = await active();
    await sessionAction(db, user, id, "end", at(5));
    for (const a of ["heartbeat", "ready", "resume", "pause"] as const) {
      const v = await sessionAction(db, user, id, a, at(6));
      expect(v.status).toBe("completed");
      expect(v.leaseRemainingMs).toBe(0);
    }
    expect(await consumed(id)).toBe(5);
    await books();
  });
});

describe("refresh, devices, pause", () => {
  it("refresh: the old session is closed at the refresh, loading is free, nothing is credited back", async () => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    const next = await startSession(db, { userId: user, game: "g", replace: id }, at(12));
    expect(await consumed(id)).toBe(12);
    await sessionAction(db, user, next.id, "ready", at(40)); // 28 s of loading
    await sessionAction(db, user, next.id, "end", at(45));
    expect((await getBalance(db, user)).availableSeconds).toBe(3600 - 12 - 5);
    await books();
  });

  it("another device cannot open a second session; ending the first lets it start", async () => {
    const id = await active();
    await expect(startSession(db, { userId: user, game: "other" }, at(3))).rejects.toMatchObject({ code: "session_active" });
    await expect(startSession(db, { userId: user, game: "other", replace: "00000000-0000-0000-0000-000000000000" }, at(3))).rejects.toMatchObject({ code: "session_active" });
    await sessionAction(db, user, id, "end", at(4));
    expect((await startSession(db, { userId: user, game: "other" }, at(5))).status).toBe("pending");
  });

  it("pausing and resuming every 0.99 s does not play for free (the fraction is carried)", async () => {
    const id = await active();
    let t = 0;
    for (let i = 0; i < 100; i++) {
      t += 0.99;
      await sessionAction(db, user, id, "pause", at(t));
      t += 0.01;
      await sessionAction(db, user, id, "resume", at(t));
    }
    const end = await sessionAction(db, user, id, "end", at(t));
    // 100 × 0.99 s = 99 s played; only the final fraction (< 1 s) may go uncharged.
    expect(end.consumedSeconds).toBeGreaterThanOrEqual(98);
    expect(end.consumedSeconds).toBeLessThanOrEqual(99);
    await books();
  });
});

describe("balance changes during a session", () => {
  it("time running out while disconnected: exactly the balance is consumed", async () => {
    await postEntry(db, { userId: user, type: "REVERSAL", seconds: 3600 - 12, source: "t", idempotencyKey: "r1" }, T0);
    const id = await active();
    const v = await sessionAction(db, user, id, "heartbeat", at(100));
    expect(v).toMatchObject({ status: "insufficient_credits", consumedSeconds: 12, remainingMs: 0 });
    expect((await getBalance(db, user)).availableSeconds).toBe(0);
    await books();
  });

  it("a credit during play extends the game at the next heartbeat", async () => {
    await postEntry(db, { userId: user, type: "REVERSAL", seconds: 3600 - 20, source: "t", idempotencyKey: "r1" }, T0);
    const id = await active(); // lease 15, 5 left
    await postEntry(db, { userId: user, type: "ADMIN_ADJUSTMENT", seconds: 600, source: "t", idempotencyKey: "c1" }, at(5));
    const v = await sessionAction(db, user, id, "heartbeat", at(10));
    expect(v.remainingMs).toBe((20 + 600 - 10) * 1000);
    expect(v.leaseRemainingMs).toBe(LEASE_SECONDS * 1000);
    await books();
  });

  it("a reversal during play takes only what is not already reserved by the game", async () => {
    const id = await active(); // 15 s reserved, 3585 available
    const r = await postEntry(db, { userId: user, type: "REVERSAL", seconds: 5000, source: "t", idempotencyKey: "r1" }, at(3));
    expect(r).toMatchObject({ status: "applied", shortfall: 5000 - 3585 });
    const v = await sessionAction(db, user, id, "heartbeat", at(10)); // the lease already granted still runs
    expect(v).toMatchObject({ status: "active", remainingMs: 5000 });
    const out = await sessionAction(db, user, id, "heartbeat", at(15));
    expect(out).toMatchObject({ status: "insufficient_credits", consumedSeconds: 15 });
    await books();
  });

  it("pause and heartbeat at the same instant, in either order, charge the same", async () => {
    // 7.5 s played each time. The half second left over by the first session is charged with the
    // second one (account carry), so: 7 s + 500 ms carried, then 8 s + nothing carried.
    const carry = async () => (await db.select({ c: schema.gameTimeAccounts.carryMs }).from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, user)))[0]!.c;
    for (const [i, order] of ([["pause", "heartbeat"], ["heartbeat", "pause"]] as const).entries()) {
      const base = 100 + i * 1000;
      const before = await carry();
      const id = await active(base);
      for (const a of order) await sessionAction(db, user, id, a, at(base + 7.5));
      const end = await sessionAction(db, user, id, "end", at(base + 100));
      expect(end.consumedSeconds * 1000 + (await carry()) - before).toBe(7500);
      expect(end.consumedSeconds).toBe([7, 8][i]);
    }
    await books();
  });
});

describe("repeated interruptions: what one user can be overcharged in total", () => {
  // Each session: ready, 1–3 heartbeats 10 s apart, then the page dies without an end signal
  // `gapMs` after its last heartbeat; the next session starts after the old lease has run out.
  // played = what really ran (ready to the moment the page died); charged = ledger.
  async function run(n: number, gapMs: (i: number) => number) {
    await postEntry(db, { userId: user, type: "ADMIN_ADJUSTMENT", seconds: 10_000, source: "test", idempotencyKey: `more-${n}` }, T0);
    let t = 0; // ms since T0
    let played = 0;
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const s = await startSession(db, { userId: user, game: "g" }, at(t / 1000));
      await sessionAction(db, user, s.id, "ready", at(t / 1000));
      const beats = 1 + (i % 3);
      for (let b = 1; b <= beats; b++) await sessionAction(db, user, s.id, "heartbeat", at((t + b * 10_000) / 1000));
      const runMs = beats * 10_000 + gapMs(i);
      played += runMs;
      ids.push(s.id);
      t += runMs + LEASE_SECONDS * 1000 + 1000; // silence, then the next session
    }
    await getState(db, user, at(t / 1000 + 60));
    let charged = 0;
    for (const id of ids) charged += (await consumed(id)) * 1000;
    await books();
    return { n, playedS: played / 1000, chargedS: charged / 1000, overS: (charged - played) / 1000 };
  }

  it.each([10, 50, 100])("%i sessions cut right after a heartbeat (worst case): exactly one lease each", async (n) => {
    const r = await run(n, () => 0);
    expect(r.overS).toBe(n * LEASE_SECONDS);
    console.info("interrupted sessions, worst case", r);
  }, 120_000);

  it.each([10, 50, 100])("%i sessions cut at a random moment between heartbeats: about two thirds of a lease each", async (n) => {
    let seed = 7 + n;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const r = await run(n, () => Math.floor(rnd() * 10_000));
    expect(r.overS).toBeLessThanOrEqual(n * LEASE_SECONDS);
    expect(r.overS).toBeGreaterThan(n * (LEASE_SECONDS - 10 - 1));
    console.info("interrupted sessions, random cut", r);
  }, 120_000);

  it.each([10, 50, 100])("%i sessions ended normally with a fraction of a second: under one second in total (account carry)", async (n) => {
    await postEntry(db, { userId: user, type: "ADMIN_ADJUSTMENT", seconds: 10_000, source: "test", idempotencyKey: `frac-${n}` }, T0);
    let t = 0;
    let played = 0;
    let charged = 0;
    for (let i = 0; i < n; i++) {
      const s = await startSession(db, { userId: user, game: "g" }, at(t / 1000));
      await sessionAction(db, user, s.id, "ready", at(t / 1000));
      const ms = 3_000 + ((i * 337) % 1000); // 3.000–3.999 s
      const end = await sessionAction(db, user, s.id, "end", at((t + ms) / 1000));
      played += ms;
      charged += end.consumedSeconds * 1000;
      t += ms + 1000;
    }
    const underS = (played - charged) / 1000;
    // Before V4 each session dropped its fraction (100 sessions: 48.2 s free). Now the fraction moves
    // to the next session: whatever is uncharged is exactly the account carry, always < 1 s.
    expect(underS).toBeLessThan(1);
    expect(underS).toBeGreaterThanOrEqual(0);
    expect(played - charged).toBe(await carryOf(user));
    console.info("fractions at the end of sessions", { n, playedS: played / 1000, chargedS: charged / 1000, underS });
    await books();
  }, 120_000);
});

const carryOf = async (u: string) => (await db.select({ c: schema.gameTimeAccounts.carryMs }).from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, u)))[0]?.c ?? 0;

describe("fractions of a second carried between sessions of the same account", () => {
  async function session(startS: number, playMs: number, how: "end" | "replace" = "end", replace?: string) {
    const s = await startSession(db, { userId: user, game: "g", replace: how === "replace" ? replace : null }, at(startS));
    await sessionAction(db, user, s.id, "ready", at(startS));
    if (how === "end") return { id: s.id, view: await sessionAction(db, user, s.id, "end", at(startS + playMs / 1000)) };
    return { id: s.id, view: null };
  }

  it("750 ms + 750 ms + 500 ms = 2 s charged, nothing left over", async () => {
    const a = await session(0, 750);
    expect([a.view!.consumedSeconds, await carryOf(user)]).toEqual([0, 750]);
    const b = await session(10, 750);
    expect([b.view!.consumedSeconds, await carryOf(user)]).toEqual([1, 500]);
    const c = await session(20, 500);
    expect([c.view!.consumedSeconds, await carryOf(user)]).toEqual([1, 0]);
    const rows = await db.select().from(schema.gameTimeLedger).where(eq(schema.gameTimeLedger.type, "GAME_TIME_CONSUMPTION"));
    expect(rows.reduce((m, r) => m - r.amountSeconds, 0)).toBe(2);
    await books();
  });

  it("opening and closing sessions every 0.99 s never plays for free", async () => {
    let played = 0;
    let charged = 0;
    for (let i = 0; i < 100; i++) {
      const r = await session(i * 5, 990);
      played += 990;
      charged += r.view!.consumedSeconds * 1000;
    }
    expect(played).toBe(99_000);
    expect(charged).toBe(99_000 - (await carryOf(user)));
    expect(played - charged).toBeLessThan(1000);
    await books();
  });

  it("the carry survives a pause that times out, a refresh (replace) and an abnormal close", async () => {
    // Paused at 2.4 s and never resumed: 2 s charged, 400 ms carried by the session, then the account.
    const p = await startSession(db, { userId: user, game: "g" }, at(0));
    await sessionAction(db, user, p.id, "ready", at(0));
    await sessionAction(db, user, p.id, "pause", at(2.4));
    await getState(db, user, at(5000));
    expect([await consumed(p.id), await carryOf(user)]).toEqual([2, 400]);
    // Refresh: the same tab replaces its session after 1.3 s (+ 400 ms carried in = 1.7 s).
    const r = await startSession(db, { userId: user, game: "g" }, at(6000));
    await sessionAction(db, user, r.id, "ready", at(6000));
    await startSession(db, { userId: user, game: "g", replace: r.id }, at(6001.3));
    expect([await consumed(r.id), await carryOf(user)]).toEqual([1, 700]);
    // The page dies: charged to the lease end, which already includes the 700 ms carried in.
    const open = (await getState(db, user, at(6001.3))).session!;
    await sessionAction(db, user, open.id, "ready", at(6002));
    await getState(db, user, at(7000));
    expect([await consumed(open.id), await carryOf(user)]).toEqual([LEASE_SECONDS, 0]);
    await books();
  });

  it("a session that cannot start for lack of time gives the carry back untouched", async () => {
    await session(0, 600);
    expect(await carryOf(user)).toBe(600);
    const b = await getBalance(db, user);
    await postEntry(db, { userId: user, type: "REVERSAL", seconds: b.availableSeconds, source: "test", idempotencyKey: "empty" }, at(1));
    // A session opened before the balance ran out reaches "ready" with nothing left to hold.
    await postEntry(db, { userId: user, type: "ADMIN_ADJUSTMENT", seconds: 1, source: "test", idempotencyKey: "one" }, at(2));
    const s = await startSession(db, { userId: user, game: "g" }, at(3));
    await postEntry(db, { userId: user, type: "REVERSAL", seconds: 1, source: "test", idempotencyKey: "none" }, at(4));
    const v = await sessionAction(db, user, s.id, "ready", at(5));
    expect(v.status).toBe("insufficient_credits");
    expect([v.consumedSeconds, await carryOf(user)]).toEqual([0, 600]);
    await books();
  });
});

describe("players who never come back: sessions are closed without them", () => {
  it("an abandoned session is closed by the sweep, charged to its lease end, its reserve released and booked", async () => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    const before = await getBalance(db, user);
    expect(before.reservedSeconds).toBeGreaterThan(0);
    // Nobody from this account ever calls again; the sweep runs on someone else's request.
    expect(await sweepStale(db, at(600))).toBe(1);
    const [s] = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, id));
    expect(s).toMatchObject({ status: "expired", endReason: "heartbeat_timeout", consumedSeconds: 10 + LEASE_SECONDS, heldSeconds: 10 + LEASE_SECONDS });
    expect(s!.endedAt).toEqual(at(10 + LEASE_SECONDS));
    const after = await getBalance(db, user);
    expect(after.reservedSeconds).toBe(0);
    expect(after.availableSeconds).toBe(3600 - 10 - LEASE_SECONDS);
    const rows = await db.select().from(schema.gameTimeLedger).where(eq(schema.gameTimeLedger.sessionId, id));
    expect(rows.map((r) => [r.type, r.amountSeconds])).toEqual([["GAME_TIME_CONSUMPTION", -(10 + LEASE_SECONDS)]]);
    expect(await sweepStale(db, at(700))).toBe(0); // nothing left to do; running again changes nothing
    await books();
  });

  it("after a two-hour database outage the session is charged to its lease end, not for the outage", async () => {
    const id = await active();
    await sessionAction(db, user, id, "heartbeat", at(10));
    // The database is unreachable for two hours: no heartbeat lands, the player freezes the game
    // at the lease end. When requests work again, the first sweep settles it.
    await sweepStale(db, at(10 + 7200));
    expect(await consumed(id)).toBe(10 + LEASE_SECONDS);
    await books();
  });

  it("stale loads and long pauses are closed uncharged; the sweep works in batches", async () => {
    const users: string[] = [];
    for (let i = 0; i < 3; i++) {
      const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: `b${i}` }).returning();
      users.push(u!.id);
      await postEntry(db, { userId: u!.id, type: "ADMIN_ADJUSTMENT", seconds: 600, source: "test", idempotencyKey: `b${i}` }, T0);
    }
    await startSession(db, { userId: users[0]!, game: "g" }, at(0)); // never ready
    const p = await startSession(db, { userId: users[1]!, game: "g" }, at(0));
    await sessionAction(db, users[1]!, p.id, "ready", at(0));
    await sessionAction(db, users[1]!, p.id, "pause", at(4.5)); // paused, never resumed
    const a = await startSession(db, { userId: users[2]!, game: "g" }, at(0));
    await sessionAction(db, users[2]!, a.id, "ready", at(0)); // never heard from again
    expect(await sweepStale(db, at(3600), 2)).toBe(2);
    expect(await sweepStale(db, at(3600), 2)).toBe(1);
    expect(await sweepStale(db, at(3600), 2)).toBe(0);
    const all = await db.select().from(schema.gameSessions);
    expect(all.filter((s) => ["pending", "active", "paused"].includes(s.status))).toEqual([]);
    const byUser = new Map(all.map((s) => [s.userId, s]));
    expect(byUser.get(users[0]!)).toMatchObject({ status: "expired", endReason: "load_timeout", consumedSeconds: 0 });
    expect(byUser.get(users[1]!)).toMatchObject({ status: "expired", endReason: "pause_timeout", consumedSeconds: 4 });
    expect(byUser.get(users[2]!)).toMatchObject({ status: "expired", endReason: "heartbeat_timeout", consumedSeconds: LEASE_SECONDS });
    for (const u of users) {
      expect((await reconcile(db, u)).problems).toEqual([]);
      expect((await getBalance(db, u)).reservedSeconds).toBe(0);
    }
  });
});
