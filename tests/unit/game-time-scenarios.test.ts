import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db, schema } from "@/server/db";
import { LEASE_SECONDS } from "@/server/game-time/config";
import { getBalance, postEntry, reconcile } from "@/server/game-time/ledger";
import { getState, sessionAction, startSession } from "@/server/game-time/sessions";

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
    for (const [i, order] of ([["pause", "heartbeat"], ["heartbeat", "pause"]] as const).entries()) {
      const base = 100 + i * 1000;
      const id = await active(base);
      for (const a of order) await sessionAction(db, user, id, a, at(base + 7.5));
      const end = await sessionAction(db, user, id, "end", at(base + 100));
      expect(end.consumedSeconds).toBe(7);
    }
    await books();
  });
});
