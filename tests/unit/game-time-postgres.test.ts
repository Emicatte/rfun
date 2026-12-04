import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Db, schema } from "@/server/db";
import { getBalance, postEntry, reconcile } from "@/server/game-time/ledger";
import { getPartner, linkPartnerUser, mockPartnerEvent, processPartnerEvent } from "@/server/game-time/partners";
import { sessionAction, startSession } from "@/server/game-time/sessions";

/**
 * Concurrency on a real PostgreSQL server with several connections (PGlite has one connection,
 * so it cannot show races). Runs only with TEST_DATABASE_URL pointing at a disposable database:
 *   TEST_DATABASE_URL=postgres://postgres@localhost:5434/gt npx vitest run tests/unit/game-time-postgres.test.ts
 */
const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite("game time under concurrency (PostgreSQL, 10 connections)", () => {
  let pool: pg.Pool;
  let db: Db;
  let user: string;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: url, max: 10 });
    db = drizzle(pool, { schema }) as unknown as Db;
    await pool.query("drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade");
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "racer" }).returning();
    user = u!.id;
  });
  afterAll(async () => pool?.end());

  it("20 simultaneous starts (tabs, devices, instances) open exactly one session", async () => {
    await postEntry(db, { userId: user, type: "ADMIN_ADJUSTMENT", seconds: 600, source: "test", idempotencyKey: "seed" });
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => startSession(db, { userId: user, game: `g${i}` })));
    const ok = results.filter((r) => r.status === "fulfilled");
    const refused = results.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason.code);
    expect(ok).toHaveLength(1);
    expect(refused.every((c) => c === "session_active")).toBe(true);
    const id = (ok[0] as PromiseFulfilledResult<{ id: string }>).value.id;
    await sessionAction(db, user, id, "ready");
    // 20 simultaneous heartbeats: each charges only what elapsed since the previous one.
    await new Promise((r) => setTimeout(r, 2100));
    await Promise.all(Array.from({ length: 20 }, () => sessionAction(db, user, id, "heartbeat")));
    const end = await sessionAction(db, user, id, "end");
    expect(end.consumedSeconds).toBeGreaterThanOrEqual(2);
    expect(end.consumedSeconds).toBeLessThanOrEqual(3);
    expect((await reconcile(db, user)).problems).toEqual([]);
  });

  it("the same credit sent 20 times at once is applied once", async () => {
    const before = (await getBalance(db, user)).availableSeconds;
    const p = getPartner("mock", { GAME_TIME_MOCK_PARTNER: "1", NODE_ENV: "test" })!;
    await linkPartnerUser(db, { partnerId: "mock", externalUserId: "ext-race", userId: user, verifiedVia: "test" });
    const ev = mockPartnerEvent({ externalUserId: "ext-race", amountMinor: "500", externalTransactionId: "race-1" });
    const out = await Promise.allSettled(Array.from({ length: 20 }, () => processPartnerEvent(db, p, ev.event, ev.raw)));
    const results = out.map((r) => (r.status === "fulfilled" ? r.value.result : `error:${(r.reason as Error).message.slice(0, 40)}`));
    expect(results.filter((r) => r === "credited")).toHaveLength(1);
    expect(results.filter((r) => r === "duplicate")).toHaveLength(19);
    expect((await getBalance(db, user)).availableSeconds).toBe(before + 300);
    expect((await reconcile(db, user)).problems).toEqual([]);
  });

  it("parallel debits and session settlement never take the balance below zero", async () => {
    const s = await startSession(db, { userId: user, game: "g" });
    await sessionAction(db, user, s.id, "ready");
    const avail = (await getBalance(db, user)).availableSeconds;
    await Promise.all([
      ...Array.from({ length: 10 }, (_, i) => postEntry(db, { userId: user, type: "REVERSAL", seconds: avail, source: "test", idempotencyKey: `rev-${i}` })),
      sessionAction(db, user, s.id, "heartbeat"),
      sessionAction(db, user, s.id, "end"),
    ]);
    const b = await getBalance(db, user);
    expect(b.availableSeconds).toBeGreaterThanOrEqual(0);
    expect(b.reservedSeconds).toBe(0);
    expect((await reconcile(db, user)).problems).toEqual([]);
  });
});
