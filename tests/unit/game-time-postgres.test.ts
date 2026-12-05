import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Db, poolConfig, schema } from "@/server/db";
import { getBalance, inTx, isBusy, isUnavailable, postEntry, reconcile } from "@/server/game-time/ledger";
import { getPartner, linkPartnerUser, mockPartnerEvent, processPartnerEvent } from "@/server/game-time/partners";
import { sessionAction, startSession, sweepStale } from "@/server/game-time/sessions";

/**
 * Concurrency on a real PostgreSQL server with several connections (PGlite has one connection,
 * so it cannot show races). Runs only with TEST_DATABASE_URL pointing at a disposable database:
 *   TEST_DATABASE_URL=postgres://postgres@localhost:5434/gt npx vitest run tests/unit/game-time-postgres.test.ts
 *
 * Staging-like run (docs/GAME_TIME_CONFIG.md): the portal's runtime role through a transaction-mode
 * PgBouncer, with the schema created by the owner role over a direct connection and the grants of
 * scripts/sql/runtime-role.sql applied:
 *   TEST_DATABASE_URL=postgres://rfun_app@127.0.0.1:6432/db \
 *   TEST_MIGRATION_DATABASE_URL=postgres://rfun_owner@localhost:5434/db?host=/tmp TEST_RUNTIME_GRANTS=1 npx vitest run …
 */
const url = process.env.TEST_DATABASE_URL;
const ownerUrl = process.env.TEST_MIGRATION_DATABASE_URL ?? url;

/** The GRANT / REVOKE / ALTER DEFAULT PRIVILEGES lines of scripts/sql/runtime-role.sql, for the role that ran the migrations. */
function runtimeGrants(owner: string): string[] {
  return readFileSync("scripts/sql/runtime-role.sql", "utf8")
    .split(";")
    .map((st) => st.replace(/^\s*--.*$/gm, "").trim())
    .filter((st) => /^(GRANT|REVOKE|ALTER DEFAULT PRIVILEGES)/i.test(st))
    .map((st) => st.replace(/\bneondb_owner\b/g, owner));
}
const suite = url ? describe : describe.skip;

suite("game time under concurrency (PostgreSQL, 10 connections)", () => {
  let pool: pg.Pool;
  let db: Db;
  // A second, independent pool: what another server instance would use.
  let pool2: pg.Pool;
  let db2: Db;
  let user: string;

  beforeAll(async () => {
    // The portal's own pool settings (no startup parameters a transaction pooler would refuse).
    pool = new pg.Pool({ ...poolConfig(url!), max: 10 });
    db = drizzle(pool, { schema }) as unknown as Db;
    pool2 = new pg.Pool({ ...poolConfig(url!), max: 10 });
    db2 = drizzle(pool2, { schema }) as unknown as Db;
    const owner = new pg.Pool({ connectionString: ownerUrl, max: 1 });
    await owner.query("drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade");
    await migrate(drizzle(owner), { migrationsFolder: "drizzle" });
    if (process.env.TEST_RUNTIME_GRANTS === "1") {
      const me = (await owner.query("select current_user as u")).rows[0].u as string;
      for (const st of runtimeGrants(me)) await owner.query(st);
    }
    await owner.end();
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "racer" }).returning();
    user = u!.id;
  });
  afterAll(async () => {
    await pool?.end();
    await pool2?.end();
  });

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

  it("two instances: pause and heartbeat racing on the same session, credits arriving meanwhile", async () => {
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "two-instances" }).returning();
    const uid = u!.id;
    await postEntry(db, { userId: uid, type: "ADMIN_ADJUSTMENT", seconds: 300, source: "test", idempotencyKey: "two-seed" });
    const s = await startSession(db, { userId: uid, game: "g" });
    await sessionAction(db2, uid, s.id, "ready");
    for (let round = 0; round < 15; round++) {
      await Promise.all([
        sessionAction(db, uid, s.id, round % 2 ? "pause" : "heartbeat"),
        sessionAction(db2, uid, s.id, round % 2 ? "resume" : "heartbeat"),
        sessionAction(db2, uid, s.id, "heartbeat"),
        postEntry(db2, { userId: uid, type: "ADMIN_ADJUSTMENT", seconds: 1, source: "test", idempotencyKey: `two-${round}` }),
      ]);
    }
    await sessionAction(db2, uid, s.id, "end");
    expect((await reconcile(db, uid)).problems).toEqual([]);
    expect((await reconcile(db2, uid)).problems).toEqual([]);
  });

  it("a lock held too long makes requests fail fast as busy, and nothing is half-written", async () => {
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "busy" }).returning();
    const uid = u!.id;
    await postEntry(db, { userId: uid, type: "ADMIN_ADJUSTMENT", seconds: 60, source: "test", idempotencyKey: "busy-seed" });
    const blocker = await pool.connect();
    try {
      await blocker.query("begin");
      await blocker.query("select * from game_time_accounts where user_id = $1 for update", [uid]);
      const started = Date.now();
      const err = await startSession(db2, { userId: uid, game: "g" }).catch((e) => e);
      expect(isBusy(err)).toBe(true);
      expect(Date.now() - started).toBeLessThan(6000); // lock_timeout 3 s, not a hung request
      await blocker.query("rollback");
    } finally {
      blocker.release();
    }
    expect(await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.userId, uid))).toHaveLength(0);
    expect((await reconcile(db, uid)).problems).toEqual([]);
  });

  it("a server restart mid-session loses nothing: a new pool continues the same session", async () => {
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "restart" }).returning();
    const uid = u!.id;
    await postEntry(db, { userId: uid, type: "ADMIN_ADJUSTMENT", seconds: 60, source: "test", idempotencyKey: "restart-seed" });
    const s = await startSession(db, { userId: uid, game: "g" });
    await sessionAction(db, uid, s.id, "ready");
    const fresh = new pg.Pool({ connectionString: url, max: 2 });
    const db3 = drizzle(fresh, { schema }) as unknown as Db;
    await new Promise((r) => setTimeout(r, 1100));
    const v = await sessionAction(db3, uid, s.id, "heartbeat");
    expect(v.status).toBe("active");
    expect(v.consumedSeconds).toBeGreaterThanOrEqual(1);
    await sessionAction(db3, uid, s.id, "end");
    await fresh.end();
    expect((await reconcile(db, uid)).problems).toEqual([]);
  });

  it("2,000 random operations in concurrent batches of 20 across both instances keep the books exact", async () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const users: string[] = [];
    for (let i = 0; i < 5; i++) {
      const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: `mix-${i}` }).returning();
      users.push(u!.id);
      await postEntry(db, { userId: u!.id, type: "ADMIN_ADJUSTMENT", seconds: 120, source: "test", idempotencyKey: `mix-seed-${i}` });
    }
    const sessions = new Map<string, string>();
    let errors = 0;
    for (let batch = 0; batch < 100; batch++) {
      await Promise.all(
        Array.from({ length: 20 }, async (_, j) => {
          const uid = users[Math.floor(rand() * users.length)]!;
          const d = rand() < 0.5 ? db : db2;
          const r = rand();
          try {
            if (r < 0.15) sessions.set(uid, (await startSession(d, { userId: uid, game: "g", replace: sessions.get(uid) })).id);
            else if (r < 0.25) await postEntry(d, { userId: uid, type: "ADMIN_ADJUSTMENT", seconds: 30, source: "test", idempotencyKey: `mix-${batch}-${j % 3}` });
            else if (r < 0.3) await postEntry(d, { userId: uid, type: "REVERSAL", seconds: 40, source: "test", idempotencyKey: `mix-r-${batch}-${j}` });
            else if (sessions.get(uid)) {
              const a = (["ready", "heartbeat", "heartbeat", "pause", "resume", "end"] as const)[Math.floor(rand() * 6)]!;
              await sessionAction(d, uid, sessions.get(uid)!, a);
            }
          } catch (e) {
            const code = (e as { code?: string }).code;
            if (code !== "no_time" && code !== "session_active" && code !== "not_found") errors++;
          }
        }),
      );
    }
    expect(errors).toBe(0);
    for (const uid of users) expect((await reconcile(db, uid)).problems).toEqual([]);
    const dup = await pool.query("select idempotency_key from game_time_ledger group by 1 having count(*) > 1");
    expect(dup.rowCount).toBe(0);
    const open = await pool.query("select user_id from game_sessions where status in ('pending','active','paused') group by 1 having count(*) > 1");
    expect(open.rowCount).toBe(0);
  });

  it("sweeps running on two instances at once close every abandoned session exactly once", async () => {
    const t0 = new Date(Date.now() - 3_600_000); // an hour ago, so every lease below has run out
    const ids: string[] = [];
    for (let i = 0; i < 30; i++) {
      const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: `gone-${i}` }).returning();
      await postEntry(db, { userId: u!.id, type: "ADMIN_ADJUSTMENT", seconds: 300, source: "test", idempotencyKey: `gone-${i}` }, t0);
      const s = await startSession(db, { userId: u!.id, game: "g" }, t0);
      await sessionAction(db, u!.id, s.id, "ready", t0);
      await sessionAction(db, u!.id, s.id, "heartbeat", new Date(t0.getTime() + 10_000));
      ids.push(s.id);
    }
    const [a, b, c] = await Promise.all([sweepStale(db), sweepStale(db2), sweepStale(db2)]);
    expect(a + b + c).toBeGreaterThanOrEqual(30); // users may be counted by more than one sweep...
    const rows = await pool.query("select status, consumed_seconds from game_sessions where id = any($1)", [ids]);
    expect(rows.rows.map((r) => `${r.status}:${r.consumed_seconds}`)).toEqual(ids.map(() => "expired:25"));
    // ...but each session is settled and booked once.
    const booked = await pool.query("select session_id, count(*)::int as n from game_time_ledger where session_id = any($1) group by 1", [ids]);
    expect(booked.rowCount).toBe(30);
    expect(booked.rows.every((r) => r.n === 1)).toBe(true);
    const reserved = await pool.query("select coalesce(sum(reserved_seconds),0)::int as r from game_time_accounts a join users u on u.id = a.user_id where u.subject like 'gone-%'");
    expect(reserved.rows[0].r).toBe(0);
  });

  it("a server killed in the middle of a write leaves nothing half-written", async () => {
    await postEntry(db, { userId: user, type: "ADMIN_ADJUSTMENT", seconds: 60, source: "test", idempotencyKey: "kill-seed" });
    const before = await getBalance(db, user);
    const killer = new pg.Client({ connectionString: url });
    await killer.connect();
    const victim = new pg.Pool({ connectionString: url, max: 1 });
    // The killed connection reports its own death; the test reads it from the rejected write.
    victim.on("error", () => {});
    victim.on("connect", (c) => c.on("error", () => {}));
    const vdb = drizzle(victim, { schema }) as unknown as Db;
    const write = inTx(vdb, undefined, async (tx) => {
      await tx.update(schema.gameTimeAccounts).set({ availableSeconds: 0 }).where(eq(schema.gameTimeAccounts.userId, user));
      const pid = (await tx.execute(sql`select pg_backend_pid() as pid`)) as unknown as { rows: { pid: number }[] };
      await killer.query("select pg_terminate_backend($1)", [pid.rows[0]!.pid]); // the process dies here
      await tx.execute(sql`select 1`);
    });
    const err = await write.catch((e: unknown) => e);
    expect(err).toMatchObject({ message: expect.any(String) });
    expect(isUnavailable(err)).toBe(true); // answered 503 "unavailable", not 500
    await victim.end().catch(() => {});
    await killer.end();
    expect(await getBalance(db, user)).toEqual(before);
    expect((await reconcile(db, user)).problems).toEqual([]);
  });
  it("20 duplicate ends racing on one session settle it once and carry its fraction once", async () => {
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "carry-race" }).returning();
    const uid = u!.id;
    await postEntry(db, { userId: uid, type: "ADMIN_ADJUSTMENT", seconds: 60, source: "test", idempotencyKey: "carry-seed" });
    const t0 = new Date(Date.now() - 60_000);
    const s = await startSession(db, { userId: uid, game: "g" }, t0);
    await sessionAction(db, uid, s.id, "ready", t0);
    const end = new Date(t0.getTime() + 2_750);
    await Promise.allSettled(Array.from({ length: 20 }, (_, i) => sessionAction(i % 2 ? db : db2, uid, s.id, "end", end)));
    const [acct] = await db.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, uid));
    const [row] = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, s.id));
    expect([row!.consumedSeconds, acct!.carryMs]).toEqual([2, 750]);
    expect((await reconcile(db, uid)).problems).toEqual([]);
  });

  it("the runtime role can delete an account (ledger entries are detached) but cannot edit the ledger or the schema", async () => {
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "leaver" }).returning();
    await postEntry(db, { userId: u!.id, type: "ADMIN_ADJUSTMENT", seconds: 5, source: "test", idempotencyKey: "leaver" });
    const edit = await pool.query("update game_time_ledger set amount_seconds = 999 where idempotency_key = 'leaver'").catch((e) => e);
    expect(edit).toBeInstanceOf(Error); // refused: no UPDATE right for the runtime role, or the append-only trigger
    if (process.env.TEST_RUNTIME_GRANTS === "1") {
      expect(edit.code).toBe("42501");
      expect((await pool.query("create table should_not_exist (x int)").catch((e) => e)).code).toBe("42501");
    }
    await db.delete(schema.users).where(eq(schema.users.id, u!.id)); // the profile's "delete my account"
    const kept = await pool.query("select user_id from game_time_ledger where idempotency_key = 'leaver'");
    expect(kept.rows).toEqual([{ user_id: null }]);
  });
});
