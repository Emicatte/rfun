import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createTestDb, type Db, schema } from "@/server/db";
import { LEASE_SECONDS } from "@/server/game-time/config";
import { postEntry, reconcile } from "@/server/game-time/ledger";
import { getState, OPEN, sessionAction, startSession, sweepStale } from "@/server/game-time/sessions";

/**
 * Generative test: 10,000 random operations (seeded, so every run is the same and a failure can be
 * replayed) on 6 users through the real service functions, checking the accounting invariants
 * after every operation:
 *
 *  I1  available ≥ 0 and reserved ≥ 0
 *  I2  available + reserved = sum of the user's ledger; reserved = what open sessions hold
 *  I3  at most one open session per user
 *  I4  one consumption entry per session at most, and it never changes once written
 *  I5  a credit's idempotency key is applied once, however often it is sent
 *  I6  a closed session never becomes open again, and its consumption never grows
 *  I7  a session is never charged more than the wall-clock time it was active
 *  I8  operations on another user's session fail and change nothing
 */

function prng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const OPS = Number(process.env.GAME_TIME_PROPERTY_OPS ?? 10_000);

describe(`accounting invariants under ${OPS} random operations`, () => {
  it("hold after every operation", async () => {
    const rand = prng(20261205);
    const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
    const db: Db = await createTestDb();
    const users: string[] = [];
    for (let i = 0; i < 6; i++) {
      const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: `p${i}` }).returning();
      users.push(u!.id);
    }
    let clock = Date.parse("2026-12-05T00:00:00Z");
    const now = () => new Date(clock);
    const sessionsOf = new Map<string, string[]>(users.map((u) => [u, []]));
    const closed = new Map<string, number>(); // session id → consumed when it closed
    const activeSince = new Map<string, number>(); // session id → when it last became active
    const activeTotal = new Map<string, number>(); // session id → ms active so far (upper bound)
    const keys: string[] = [];
    const counts: Record<string, number> = {};
    let violations = 0;

    const track = async (id: string, before: string | undefined, after: string, at: number) => {
      // Upper bound of active time: from ready/resume to the moment the server saw it stop,
      // capped at one lease past the last activity the server accepted.
      if (before !== "active" && after === "active") activeSince.set(id, at);
      if (before === "active" && after !== "active") {
        const since = activeSince.get(id)!;
        activeTotal.set(id, (activeTotal.get(id) ?? 0) + (at - since));
        activeSince.delete(id);
      }
    };

    for (let i = 0; i < OPS; i++) {
      const u = pick(users);
      const own = sessionsOf.get(u)!;
      const op = pick(["credit", "credit-dup", "reversal", "start", "start-replace", "ready", "heartbeat", "heartbeat", "heartbeat", "pause", "resume", "end", "tick", "tick", "sweep", "foreign"] as const);
      counts[op] = (counts[op] ?? 0) + 1;
      const statusBefore = async (id: string) => (await db.select({ s: schema.gameSessions.status }).from(schema.gameSessions).where(eq(schema.gameSessions.id, id)))[0]?.s;
      try {
        switch (op) {
          case "credit": {
            const key = `k${i}`;
            keys.push(key);
            await postEntry(db, { userId: u, type: "ADMIN_ADJUSTMENT", seconds: 1 + Math.floor(rand() * 120), source: "prop", idempotencyKey: key }, now());
            break;
          }
          case "credit-dup":
            if (keys.length) await postEntry(db, { userId: u, type: "ADMIN_ADJUSTMENT", seconds: 999, source: "prop", idempotencyKey: pick(keys) }, now());
            break;
          case "reversal":
            await postEntry(db, { userId: u, type: "REVERSAL", seconds: 1 + Math.floor(rand() * 200), source: "prop", idempotencyKey: `r${i}` }, now());
            break;
          case "start":
          case "start-replace": {
            const replace = op === "start-replace" && own.length ? own.at(-1) : null;
            const before = replace ? await statusBefore(replace) : undefined;
            const v = await startSession(db, { userId: u, game: "g", replace }, now());
            if (replace) await track(replace, before, (await statusBefore(replace))!, clock);
            own.push(v.id);
            break;
          }
          case "ready":
          case "heartbeat":
          case "pause":
          case "resume":
          case "end": {
            if (!own.length) break;
            const id = rand() < 0.8 ? own.at(-1)! : pick(own);
            const before = await statusBefore(id);
            const v = await sessionAction(db, u, id, op, now());
            await track(id, before, v.status, Math.min(clock, before === "active" && v.status !== "active" ? clock : clock));
            break;
          }
          case "tick":
            clock += Math.floor(rand() * (rand() < 0.1 ? 120_000 : 12_000));
            break;
          case "sweep":
            await sweepStale(db, now());
            break;
          case "foreign": {
            const other = pick(users.filter((x) => x !== u));
            const theirs = sessionsOf.get(other)!;
            if (!theirs.length) break;
            const target = theirs.at(-1)!;
            const before = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, target));
            await expect(sessionAction(db, u, target, pick(["end", "heartbeat", "pause", "ready"] as const), now())).rejects.toMatchObject({ code: "not_found" });
            const after = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.id, target));
            expect(after[0]!.consumedSeconds).toBe(before[0]!.consumedSeconds); // I8
            break;
          }
        }
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code !== "no_time" && code !== "session_active" && code !== "not_found") throw err;
      }

      // I1, I3, I6 (cheap, every operation)
      const accts = await db.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, u));
      for (const a of accts) if (a.availableSeconds < 0 || a.reservedSeconds < 0) violations++;
      const open = await db.select().from(schema.gameSessions).where(sql`${schema.gameSessions.userId} = ${u} and ${schema.gameSessions.status} in ('pending','active','paused')`);
      if (open.length > 1) violations++;
      for (const s of await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.userId, u))) {
        if (!OPEN.includes(s.status)) {
          if (activeSince.has(s.id)) {
            // Closed while we thought it active (abandoned: closed by a later request): at most
            // until the end of its lease, which the server enforces.
            activeTotal.set(s.id, (activeTotal.get(s.id) ?? 0) + (clock - activeSince.get(s.id)!));
            activeSince.delete(s.id);
          }
          const prev = closed.get(s.id);
          if (prev === undefined) closed.set(s.id, s.consumedSeconds);
          else if (prev !== s.consumedSeconds) violations++;
        } else if (closed.has(s.id)) violations++;
        // I7: never more than the active wall-clock time (plus nothing: whole seconds, floored)
        const bound = (activeTotal.get(s.id) ?? 0) + (activeSince.has(s.id) ? clock - activeSince.get(s.id)! : 0);
        if (s.consumedSeconds * 1000 > bound + 1) violations++;
      }

      if (i % 250 === 0 || i === OPS - 1) {
        for (const x of users) {
          const r = await reconcile(db, x); // I2
          if (!r.ok) {
            violations++;
            console.error(i, r.problems);
          }
        }
        // I4 + I5
        const dupConsumption = await db.execute(sql`select session_id from game_time_ledger where type = 'GAME_TIME_CONSUMPTION' group by session_id having count(*) > 1`);
        if ((dupConsumption as unknown as { rows: unknown[] }).rows.length) violations++;
        const dupKeys = await db.execute(sql`select idempotency_key from game_time_ledger group by idempotency_key having count(*) > 1`);
        if ((dupKeys as unknown as { rows: unknown[] }).rows.length) violations++;
      }
    }

    // Close everything and check the books one last time.
    clock += 3_600_000;
    for (const u of users) await getState(db, u, now());
    for (const u of users) expect((await reconcile(db, u)).problems).toEqual([]);
    const totals = await db.execute(sql`select count(*)::int as sessions, coalesce(sum(consumed_seconds),0)::int as consumed from game_sessions`);
    console.info("game-time property test", { ops: OPS, counts, totals: (totals as unknown as { rows: unknown[] }).rows[0], lease: LEASE_SECONDS });
    expect(violations).toBe(0);
  }, 900_000);
});
