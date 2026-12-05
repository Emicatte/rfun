import { and, eq, or, sql } from "drizzle-orm";
import { type Db, schema } from "../db";
import { HEARTBEAT_SECONDS, leaseSeconds, LOAD_TIMEOUT_SECONDS, PAUSE_TIMEOUT_SECONDS } from "./config";
import { type Account, dbNow, inTx, insertConsumption, lockAccount, saveAccount } from "./ledger";

/**
 * Game sessions, charged on the database clock.
 *
 *  start      a session in "pending": nothing is held or charged while the game loads
 *  ready      "active": up to the lease (15 s) moves from the balance into the reserve (the lease);
 *             the game may run until lease_until
 *  heartbeat  charges the whole seconds elapsed since the checkpoint (never past lease_until),
 *             then tops the lease back up to 15 s, or to whatever is left
 *  pause      charges whole seconds up to now, keeps the fraction of a second for the resume and
 *             gives the rest of the lease back; nothing runs and nothing is held while paused
 *  end        charges up to now (at most lease_until) and settles
 *
 * Settling writes one GAME_TIME_CONSUMPTION entry with the seconds played and returns any unused
 * reserve to the balance. A session whose lease ran out without a heartbeat is settled as expired
 * and charged up to lease_until (the time the game was authorized to run). Every change runs in a
 * transaction holding the account row lock, so tabs, devices and server instances serialize per
 * user; a partial unique index allows one open session per user.
 *
 * Accounting bounds (docs/GAME_TIME_ACCOUNTING.md): a page that disappears without its "end" is
 * charged at most one lease (15 s) it did not use; a session's final fraction of a second moves to the
 * account (carry_ms) and is charged with the next session, so at most 999 ms per account is ever
 * left uncharged; nothing else is rounded.
 */

export type Session = typeof schema.gameSessions.$inferSelect;
type Status = Session["status"];
export const OPEN: Status[] = ["pending", "active", "paused"];
const OPEN_SQL = sql`${schema.gameSessions.status} in ('pending', 'active', 'paused')`;

export class GameTimeError extends Error {
  constructor(
    public code: "no_time" | "session_active" | "not_found",
    public session?: SessionView,
  ) {
    super(code);
  }
}

export type SessionView = {
  id: string;
  game: string;
  status: Status;
  endReason: string | null;
  /** Everything still playable: balance plus the unexpired part of the lease, in ms. */
  remainingMs: number;
  /** How long the game may run without another successful heartbeat, in ms. */
  leaseRemainingMs: number;
  heartbeatSeconds: number;
  consumedSeconds: number;
  serverNow: string;
};

export function view(s: Session, acct: Pick<Account, "availableSeconds">, now: Date): SessionView {
  const active = s.status === "active" && s.leaseUntil !== null;
  const leaseRemainingMs = active ? Math.max(0, s.leaseUntil!.getTime() - now.getTime()) : 0;
  return {
    id: s.id,
    game: s.productSlug,
    status: s.status,
    endReason: s.endReason,
    remainingMs: acct.availableSeconds * 1000 + leaseRemainingMs,
    leaseRemainingMs,
    heartbeatSeconds: HEARTBEAT_SECONDS,
    consumedSeconds: s.consumedSeconds,
    serverNow: now.toISOString(),
  };
}

/** Charges whole seconds from the checkpoint up to `until` (never beyond what the session holds). */
function charge(s: Session, until: Date) {
  if (!s.checkpointAt) return;
  const ms = until.getTime() - s.checkpointAt.getTime();
  if (ms <= 0) return;
  const secs = Math.min(Math.floor(ms / 1000), s.heldSeconds - s.consumedSeconds);
  s.consumedSeconds += secs;
  s.checkpointAt = new Date(s.checkpointAt.getTime() + secs * 1000);
}

/** Moves up to `want` seconds from the balance into this session's reserve; returns the new outstanding lease. */
function topUp(s: Session, acct: Account, want: number): number {
  const outstanding = s.heldSeconds - s.consumedSeconds;
  const add = Math.max(0, Math.min(want - outstanding, acct.availableSeconds));
  acct.availableSeconds -= add;
  acct.reservedSeconds += add;
  s.heldSeconds += add;
  return outstanding + add;
}

/**
 * The part of a second played but not charged when a session stops at `endedAt`: the time since the
 * checkpoint (never past the lease end) for a running session, the pause carry for a paused one.
 */
function unchargedMs(s: Session, endedAt: Date): number {
  if (!s.checkpointAt) return s.carryMs;
  const until = s.leaseUntil && s.leaseUntil < endedAt ? s.leaseUntil : endedAt;
  return Math.max(0, Math.min(999, until.getTime() - s.checkpointAt.getTime()));
}

async function settle(tx: Db, acct: Account, s: Session, status: Status, reason: string, endedAt: Date, now: Date) {
  // The fraction of a second already played goes to the account: the next session starts its
  // clock that much earlier (see "ready"), so short sessions repeated never play for free.
  acct.carryMs = Math.min(999, acct.carryMs + unchargedMs(s, endedAt));
  const unused = s.heldSeconds - s.consumedSeconds;
  acct.availableSeconds += unused;
  acct.reservedSeconds -= s.heldSeconds;
  if (s.consumedSeconds > 0) {
    acct.consumedSeconds += s.consumedSeconds;
    await insertConsumption(tx, acct, s, s.consumedSeconds, now);
  }
  s.heldSeconds = s.consumedSeconds;
  s.status = status;
  s.endReason = reason;
  s.endedAt = endedAt;
  s.leaseUntil = null;
  s.checkpointAt = null;
  s.carryMs = 0;
  await saveAccount(tx, acct, now);
  await saveSession(tx, s, now);
}

async function saveSession(tx: Db, s: Session, now: Date) {
  const { id, ...rest } = s;
  s.updatedAt = now;
  await tx
    .update(schema.gameSessions)
    .set({ ...rest, updatedAt: now })
    .where(eq(schema.gameSessions.id, id));
}

function isStale(s: Session, now: Date): string | null {
  const t = now.getTime();
  if (s.status === "pending" && s.createdAt.getTime() + LOAD_TIMEOUT_SECONDS * 1000 < t) return "load_timeout";
  if (s.status === "active" && s.leaseUntil && s.leaseUntil.getTime() < t) return "heartbeat_timeout";
  if (s.status === "paused" && s.updatedAt.getTime() + PAUSE_TIMEOUT_SECONDS * 1000 < t) return "pause_timeout";
  return null;
}

/** Closes abandoned sessions among `rows` (account already locked, rows locked). */
async function settleStale(tx: Db, acct: Account, rows: Session[], now: Date) {
  for (const s of rows) {
    if (!OPEN.includes(s.status)) continue;
    const reason = isStale(s, now);
    if (!reason) continue;
    if (s.status === "active") {
      charge(s, s.leaseUntil!); // the time the game was authorized to run is charged
      // The lease ran out because the balance did: that is running out of time, not abandonment.
      if (acct.availableSeconds === 0) {
        await settle(tx, acct, s, "insufficient_credits", "no_time", s.leaseUntil!, now);
        continue;
      }
      await settle(tx, acct, s, "expired", reason, s.leaseUntil!, now);
    } else await settle(tx, acct, s, "expired", reason, now, now);
  }
}

/** Locks the account, then the user's open sessions (and `id`, if given), in one statement. */
async function lockSessions(tx: Db, userId: string, now: Date, id?: string) {
  const acct = await lockAccount(tx, userId);
  const rows = await tx
    .select()
    .from(schema.gameSessions)
    .where(and(eq(schema.gameSessions.userId, userId), id ? or(OPEN_SQL, eq(schema.gameSessions.id, id)) : OPEN_SQL))
    .for("update");
  await settleStale(tx, acct, rows, now);
  return { acct, rows };
}

export async function startSession(db: Db, input: { userId: string; game: string; replace?: string | null }, now?: Date): Promise<SessionView> {
  try {
    return await inTx(db, now, async (tx, now) => {
      const { acct, rows } = await lockSessions(tx, input.userId, now);
      let open = rows.filter((s) => OPEN.includes(s.status));
      // The same tab starting again (refresh, restart) closes its own previous session first.
      const mine = open.find((s) => s.id === input.replace);
      if (mine) {
        await close(tx, acct, mine, "replaced", now);
        open = open.filter((s) => s !== mine);
      }
      if (open[0]) throw new GameTimeError("session_active", view(open[0], acct, now));
      if (acct.availableSeconds <= 0) throw new GameTimeError("no_time");
      const [s] = await tx.insert(schema.gameSessions).values({ userId: input.userId, productSlug: input.game, createdAt: now, updatedAt: now }).returning();
      return view(s!, acct, now);
    });
  } catch (err) {
    // Backstop: the partial unique index caught a concurrent start that bypassed the lock.
    if (isUniqueViolation(err)) throw new GameTimeError("session_active");
    throw err;
  }
}

function isUniqueViolation(err: unknown): boolean {
  for (let e = err as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) if (e.code === "23505") return true;
  return false;
}

type Action = "ready" | "heartbeat" | "pause" | "resume" | "end";

export async function sessionAction(db: Db, userId: string, id: string, action: Action, now?: Date): Promise<SessionView> {
  return inTx(db, now, async (tx, now) => {
    const { acct, rows } = await lockSessions(tx, userId, now, id);
    // Only this user's sessions are ever read: another user's id is the same as a missing one.
    const s = rows.find((r) => r.id === id);
    if (!s) throw new GameTimeError("not_found");
    switch (action) {
      case "ready":
        if (s.status === "pending") {
          s.startedAt = now;
          // The previous session's uncharged fraction moves into this one (same row lock).
          s.carryMs = acct.carryMs;
          acct.carryMs = 0;
          await activate(tx, acct, s, now);
        }
        break;
      case "resume":
        if (s.status === "paused") await activate(tx, acct, s, now);
        break;
      case "heartbeat":
        if (s.status === "active") {
          // Lease comparison in staging: how late heartbeats arrive (accepted ones; expired ones are
          // logged by the route). Due every HEARTBEAT_SECONDS; more than 1 s late is worth counting.
          const gapMs = s.lastHeartbeatAt ? now.getTime() - s.lastHeartbeatAt.getTime() : 0;
          if (gapMs > (HEARTBEAT_SECONDS + 1) * 1000 && process.env.NODE_ENV !== "test") console.info(JSON.stringify({ level: "info", msg: "game_time_heartbeat_late", gapMs, leaseSeconds: leaseSeconds() }));
          charge(s, now);
          s.lastHeartbeatAt = now;
          const lease = topUp(s, acct, leaseSeconds());
          if (lease === 0) await settle(tx, acct, s, "insufficient_credits", "no_time", now, now);
          else {
            s.leaseUntil = new Date(s.checkpointAt!.getTime() + lease * 1000);
            await saveAccount(tx, acct, now);
            await saveSession(tx, s, now);
          }
        }
        break;
      case "pause":
        if (s.status === "active") {
          charge(s, now);
          // The fraction of a second already played is kept for the resume: pausing and resuming
          // repeatedly never plays for free.
          s.carryMs = Math.max(0, Math.min(999, now.getTime() - s.checkpointAt!.getTime()));
          const unused = s.heldSeconds - s.consumedSeconds;
          acct.availableSeconds += unused;
          acct.reservedSeconds -= unused;
          s.heldSeconds = s.consumedSeconds;
          s.status = "paused";
          s.leaseUntil = null;
          s.checkpointAt = null;
          await saveAccount(tx, acct, now);
          await saveSession(tx, s, now);
        }
        break;
      case "end":
        if (OPEN.includes(s.status)) await close(tx, acct, s, "ended_by_player", now);
        break;
    }
    return view(s, acct, now);
  });
}

async function activate(tx: Db, acct: Account, s: Session, now: Date) {
  // A resumed session starts its clock where the pause left the current second.
  s.checkpointAt = new Date(now.getTime() - s.carryMs);
  s.carryMs = 0;
  s.lastHeartbeatAt = now;
  const lease = topUp(s, acct, leaseSeconds());
  if (lease === 0) return settle(tx, acct, s, "insufficient_credits", "no_time", now, now);
  s.status = "active";
  s.leaseUntil = new Date(s.checkpointAt.getTime() + lease * 1000);
  await saveAccount(tx, acct, now);
  await saveSession(tx, s, now);
}

async function close(tx: Db, acct: Account, s: Session, reason: string, now: Date) {
  if (s.status === "active") charge(s, s.leaseUntil && s.leaseUntil < now ? s.leaseUntil : now);
  await settle(tx, acct, s, s.status === "pending" ? "terminated" : "completed", reason, now, now);
}

/** The user's balance and open session, after closing anything abandoned (database clock). */
export async function getState(db: Db, userId: string, now?: Date): Promise<{ availableSeconds: number; session: SessionView | null }> {
  const [open] = await db.select().from(schema.gameSessions).where(and(eq(schema.gameSessions.userId, userId), OPEN_SQL)).limit(1);
  const [acct] = await db.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, userId)).limit(1);
  if (!open) return { availableSeconds: acct?.availableSeconds ?? 0, session: null };
  const t = now ?? (await dbNow(db));
  if (!isStale(open, t)) return { availableSeconds: acct?.availableSeconds ?? 0, session: view(open, acct ?? { availableSeconds: 0 }, t) };
  return inTx(db, t, async (tx, t) => {
    const { acct, rows } = await lockSessions(tx, userId, t);
    const still = rows.find((s) => OPEN.includes(s.status));
    return { availableSeconds: acct.availableSeconds, session: still ? view(still, acct, t) : null };
  });
}

/**
 * Closes abandoned sessions of up to `limit` users: expired leases are charged to their end,
 * stale loads and pauses are closed uncharged, reserved time goes back to the balance and each
 * consumption is booked. Safe to run on several instances at once (every user is settled under
 * the same row locks as a request). Called after game-time requests (see sweepSoon) and usable
 * from a scheduled job.
 */
export async function sweepStale(db: Db, now?: Date, limit = 100): Promise<number> {
  const t = now ?? (await dbNow(db));
  const candidates = await db
    .selectDistinct({ userId: schema.gameSessions.userId })
    .from(schema.gameSessions)
    .where(
      sql`(${schema.gameSessions.status} = 'pending' and ${schema.gameSessions.createdAt} < ${new Date(t.getTime() - LOAD_TIMEOUT_SECONDS * 1000)})
       or (${schema.gameSessions.status} = 'active' and ${schema.gameSessions.leaseUntil} < ${t})
       or (${schema.gameSessions.status} = 'paused' and ${schema.gameSessions.updatedAt} < ${new Date(t.getTime() - PAUSE_TIMEOUT_SECONDS * 1000)})`,
    )
    .limit(limit);
  for (const { userId } of candidates) await getState(db, userId, t);
  return candidates.length;
}
