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
 *  I7  the lease semantics (all times on the server clock):
 *        observed   = time from ready/resume to the last signal the server accepted while the
 *                     lease was valid (heartbeat, pause, end, replace)
 *        authorized = time from ready/resume to where the run stopped: that accepted signal, or the
 *                     lease end when the page went silent (abnormal close)
 *        carry in   = the uncharged fraction (< 1 s) the account brought into the session at ready
 *      per session:
 *      I7a charged ≤ authorized + carry in               (never beyond what the server allowed)
 *      I7b charged ≤ observed + carry in, unless closed abnormally (normal close: only what was seen)
 *      I7c charged > observed + carry in − 1 s           (less than one second left uncharged)
 *      I7d charged − observed − carry in ≤ lease, when closed abnormally (the abnormal-close estimate)
 *      per account, whenever no session is open (exact, to the millisecond):
 *      I7e Σ charged + account carry = Σ authorized, with 0 ≤ account carry < 1 s
 *          (nothing played is lost or invented between sessions: at most 999 ms per account is
 *          ever uncharged, however many sessions it opens)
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
    type Life = { activeFrom: number | null; leaseUntil: number; lastSignal: number; observed: number; authorized: number; abnormal: boolean; runs: number; carryIn: number };
    const life = new Map<string, Life>();
    const lifeOf = (id: string) => {
      let x = life.get(id);
      if (!x) life.set(id, (x = { activeFrom: null, leaseUntil: 0, lastSignal: 0, observed: 0, authorized: 0, abnormal: false, runs: 0, carryIn: 0 }));
      return x;
    };
    const keys: string[] = [];
    const counts: Record<string, number> = {};
    let violations = 0;
    const violation = (what: string, detail: unknown) => {
      violations++;
      if (violations <= 5) console.error("violation", what, detail);
    };
    const closeAbnormally = (x: Life) => {
      x.authorized += x.leaseUntil - x.activeFrom!;
      x.activeFrom = null;
      x.abnormal = true;
    };

    /** Follows one session from the server's answers: what was observed and what was authorized. */
    const track = (id: string, op: string, before: string | undefined, after: { status: string; leaseRemainingMs: number }, t: number, carryBefore = 0) => {
      const x = lifeOf(id);
      const nowActive = after.status === "active";
      if (before !== "active") {
        if (op === "ready" && before === "pending" && nowActive) x.carryIn = carryBefore;
        if (nowActive) {
          x.activeFrom = t;
          x.runs++;
          x.lastSignal = t;
          x.leaseUntil = t + after.leaseRemainingMs;
        }
        return;
      }
      if (x.activeFrom === null) return violation("untracked active session", id);
      if (t > x.leaseUntil) {
        // The lease had run out: the server closes the session at the lease end before this request.
        if (nowActive) violation("signal accepted after the lease ended", id);
        return closeAbnormally(x);
      }
      if (nowActive) {
        if (op === "heartbeat") {
          x.observed += t - x.lastSignal;
          x.lastSignal = t;
          x.leaseUntil = t + after.leaseRemainingMs;
        }
        return;
      }
      // Accepted stop: pause, end, replace, or a heartbeat that found no time left.
      x.observed += t - x.lastSignal;
      x.authorized += t - x.activeFrom;
      x.activeFrom = null;
    };
    const overcharge: number[] = []; // ms charged beyond observed + carry in, per abnormally closed session
    const undercharge: number[] = []; // ms observed + carried in but not charged, per closed session
    const leftUncharged: number[] = []; // ms left in each account's carry at the very end
    const checkClosed = (id: string, charged: number, x: Life) => {
      const seen = x.observed + x.carryIn;
      if (charged > x.authorized + x.carryIn) violation("I7a", { id, charged, authorized: x.authorized, carryIn: x.carryIn });
      if (!x.abnormal && charged > seen) violation("I7b", { id, charged, observed: x.observed, carryIn: x.carryIn });
      if (charged <= seen - 1000) violation("I7c", { id, charged, observed: x.observed, carryIn: x.carryIn });
      if (x.abnormal && charged - seen > LEASE_SECONDS * 1000) violation("I7d", { id, charged, observed: x.observed, carryIn: x.carryIn });
      if (x.abnormal) overcharge.push(Math.max(0, charged - seen));
      undercharge.push(Math.max(0, seen - charged));
    };

    for (let i = 0; i < OPS; i++) {
      const u = pick(users);
      const own = sessionsOf.get(u)!;
      // Weighted towards sessions that run, pause and resume several times, with sub-second steps,
      // so the lease, the pause carry and abnormal closes are all exercised.
      const op = pick(["credit", "credit-dup", "reversal", "start", "start-replace", "ready", "ready", "heartbeat", "heartbeat", "heartbeat", "heartbeat", "pause", "pause", "resume", "resume", "resume", "end", "tick", "tick-small", "tick-small", "tick-small", "sweep", "foreign"] as const);
      counts[op] = (counts[op] ?? 0) + 1;
      const carryOf = async (id: string) => (await db.select({ c: schema.gameTimeAccounts.carryMs }).from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, id)))[0]?.c ?? 0;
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
            if (replace) track(replace, "replace", before, { status: (await statusBefore(replace))!, leaseRemainingMs: 0 }, clock);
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
            const carryBefore = await carryOf(u);
            const v = await sessionAction(db, u, id, op, now());
            track(id, op, before, v, clock, carryBefore);
            break;
          }
          case "tick":
            clock += Math.floor(rand() * (rand() < 0.1 ? 120_000 : 12_000));
            break;
          case "tick-small":
            clock += Math.floor(rand() * 2_500);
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
      for (const a of accts) if (a.availableSeconds < 0 || a.reservedSeconds < 0) violation("I1", a);
      const open = await db.select().from(schema.gameSessions).where(sql`${schema.gameSessions.userId} = ${u} and ${schema.gameSessions.status} in ('pending','active','paused')`);
      if (open.length > 1) violation("I3", u);
      for (const s of await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.userId, u))) {
        const x = lifeOf(s.id);
        const charged = s.consumedSeconds * 1000;
        if (!OPEN.includes(s.status)) {
          if (x.activeFrom !== null) {
            // Closed by another request (sweep, a later start): only possible once its lease ran out.
            if (clock <= x.leaseUntil) violation("closed inside its lease by nobody", s.id);
            closeAbnormally(x);
          }
          const prev = closed.get(s.id);
          if (prev === undefined) {
            closed.set(s.id, s.consumedSeconds);
            checkClosed(s.id, charged, x);
          } else if (prev !== s.consumedSeconds) violation("I6 consumption changed", s.id);
        } else {
          if (closed.has(s.id)) violation("I6 reopened", s.id);
          if (charged > x.observed + x.carryIn) violation("I7b open", { id: s.id, charged, observed: x.observed, carryIn: x.carryIn });
        }
      }
      // I7e: with no session open, every millisecond authorized is either charged or carried.
      if (!open.length) {
        const mine = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.userId, u));
        const charged = mine.reduce((m, s) => m + s.consumedSeconds * 1000, 0);
        const authorized = mine.reduce((m, s) => m + lifeOf(s.id).authorized, 0);
        const carry = accts[0]?.carryMs ?? 0;
        if (charged + carry !== authorized || carry < 0 || carry >= 1000) violation("I7e", { u, charged, carry, authorized });
      }

      if (i % 250 === 0 || i === OPS - 1) {
        for (const x of users) {
          const r = await reconcile(db, x); // I2
          if (!r.ok) violation("I2", { i, problems: r.problems });
        }
        // I4 + I5
        const dupConsumption = await db.execute(sql`select session_id from game_time_ledger where type = 'GAME_TIME_CONSUMPTION' group by session_id having count(*) > 1`);
        if ((dupConsumption as unknown as { rows: unknown[] }).rows.length) violation("I4", dupConsumption);
        const dupKeys = await db.execute(sql`select idempotency_key from game_time_ledger group by idempotency_key having count(*) > 1`);
        if ((dupKeys as unknown as { rows: unknown[] }).rows.length) violation("I5", dupKeys);
      }
    }

    // Close everything and check the books one last time.
    clock += 3_600_000;
    for (const u of users) await getState(db, u, now());
    for (const u of users) expect((await reconcile(db, u)).problems).toEqual([]);
    const totals = await db.execute(sql`select count(*)::int as sessions, coalesce(sum(consumed_seconds),0)::int as consumed from game_sessions`);
    // Sessions still open at the end were closed by the last getState: check them too.
    for (const s of await db.select().from(schema.gameSessions)) {
      if (closed.has(s.id)) continue;
      const x = lifeOf(s.id);
      if (x.activeFrom !== null) closeAbnormally(x);
      checkClosed(s.id, s.consumedSeconds * 1000, x);
    }
    for (const u of users) {
      const mine = await db.select().from(schema.gameSessions).where(eq(schema.gameSessions.userId, u));
      const [a] = await db.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, u));
      const charged = mine.reduce((m, s) => m + s.consumedSeconds * 1000, 0);
      const authorized = mine.reduce((m, s) => m + lifeOf(s.id).authorized, 0);
      if (charged + (a?.carryMs ?? 0) !== authorized) violation("I7e final", { u, charged, carry: a?.carryMs, authorized });
      leftUncharged.push(a?.carryMs ?? 0);
    }
    const runsPerSession = [...life.values()].reduce((m, x) => ({ ...m, [x.runs]: (m[x.runs] ?? 0) + 1 }), {} as Record<number, number>);
    const stats = (xs: number[]) => ({ n: xs.length, max: Math.max(0, ...xs), mean: xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0 });
    console.info("game-time property test", {
      ops: OPS,
      counts,
      totals: (totals as unknown as { rows: unknown[] }).rows[0],
      lease: LEASE_SECONDS,
      runsPerSession,
      overchargeMsAbnormal: stats(overcharge),
      underchargeMs: stats(undercharge),
      accountCarryAtEndMs: stats(leftUncharged),
    });
    expect(violations).toBe(0);
  }, 900_000);
});
