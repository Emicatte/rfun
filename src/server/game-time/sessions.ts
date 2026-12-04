import { and, eq, sql } from "drizzle-orm";
import { type Db, schema } from "../db";
import { HEARTBEAT_SECONDS, LEASE_SECONDS, LOAD_TIMEOUT_SECONDS, PAUSE_TIMEOUT_SECONDS } from "./config";
import { type Account, dbNow, insertConsumption, lockAccount, saveAccount } from "./ledger";

/**
 * Game sessions, charged on the server clock.
 *
 *  start      a session in "pending": nothing is held or charged while the game loads
 *  ready      "active": up to LEASE_SECONDS move from the balance into the reserve (the lease);
 *             the game may run until lease_until
 *  heartbeat  charges the whole seconds elapsed since the checkpoint (never past lease_until),
 *             then tops the lease back up to LEASE_SECONDS, or to whatever is left
 *  pause      charges up to now and gives the rest of the lease back; nothing runs while paused
 *  end        charges up to now (at most lease_until) and settles
 *
 * Settling writes one GAME_TIME_CONSUMPTION entry with the seconds played and returns any unused
 * reserve to the balance. A session whose lease ran out without a heartbeat is settled as expired
 * and charged up to lease_until (the time the game was authorized to run). Every change runs in a
 * transaction holding the account row lock, so tabs, devices and server instances serialize per
 * user; a partial unique index allows one open session per user.
 */

export type Session = typeof schema.gameSessions.$inferSelect;
type Status = Session["status"];
export const OPEN: Status[] = ["pending", "active", "paused"];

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

async function settle(tx: Db, acct: Account, s: Session, status: Status, reason: string, endedAt: Date, now: Date) {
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

/** Closes this user's abandoned session, if any (account already locked). */
async function settleStale(tx: Db, acct: Account, now: Date) {
  const open = await tx
    .select()
    .from(schema.gameSessions)
    .where(and(eq(schema.gameSessions.userId, acct.userId), sql`${schema.gameSessions.status} in ('pending', 'active', 'paused')`))
    .for("update");
  for (const s of open) {
    const reason = isStale(s, now);
    if (!reason) continue;
    if (s.status === "active") {
      charge(s, s.leaseUntil!); // the time the game was authorized to run is charged
      // The lease ran out because the balance did: that is running out of time, not abandonment.
      if (acct.availableSeconds === 0) {
        await settle(tx, acct, s, "insufficient_credits", "no_time", s.leaseUntil!, now);
        continue;
      }
    }
    await settle(tx, acct, s, "expired", reason, s.status === "active" ? s.leaseUntil! : now, now);
  }
  return open.filter((s) => OPEN.includes(s.status));
}

async function inTx<T>(db: Db, now: Date | undefined, fn: (tx: Db, now: Date) => Promise<T>): Promise<T> {
  return db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    return fn(tx, now ?? (await dbNow(tx)));
  });
}

export async function startSession(db: Db, input: { userId: string; game: string; replace?: string | null }, now?: Date): Promise<SessionView> {
  try {
    return await inTx(db, now, async (tx, now) => {
      const acct = await lockAccount(tx, input.userId);
      let open = await settleStale(tx, acct, now);
      // The same tab starting again (refresh, restart) closes its own previous session first.
      const mine = open.find((s) => s.id === input.replace);
      if (mine) {
        await close(tx, acct, mine, "replaced", now);
        open = open.filter((s) => s !== mine);
      }
      if (open[0]) throw new GameTimeError("session_active", view(open[0], acct, now));
      if (acct.availableSeconds <= 0) throw new GameTimeError("no_time");
      const [s] = await tx.insert(schema.gameSessions).values({ userId: input.userId, productSlug: input.game, createdAt: now, updatedAt: now }).returning();
      await saveAccount(tx, acct, now);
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

/** Locks account and session; refuses sessions of other users (same answer as a missing one). */
async function load(tx: Db, userId: string, id: string, now: Date) {
  const acct = await lockAccount(tx, userId);
  await settleStale(tx, acct, now);
  const [s] = await tx
    .select()
    .from(schema.gameSessions)
    .where(and(eq(schema.gameSessions.id, id), eq(schema.gameSessions.userId, userId)))
    .for("update");
  if (!s) throw new GameTimeError("not_found");
  return { acct, s };
}

type Action = "ready" | "heartbeat" | "pause" | "resume" | "end";

export async function sessionAction(db: Db, userId: string, id: string, action: Action, now?: Date): Promise<SessionView> {
  return inTx(db, now, async (tx, now) => {
    const { acct, s } = await load(tx, userId, id, now);
    switch (action) {
      case "ready":
        if (s.status === "pending") {
          s.startedAt = now;
          await activate(tx, acct, s, now);
        }
        break;
      case "resume":
        if (s.status === "paused") await activate(tx, acct, s, now);
        break;
      case "heartbeat":
        if (s.status === "active") {
          charge(s, now);
          s.lastHeartbeatAt = now;
          const lease = topUp(s, acct, LEASE_SECONDS);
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
  s.checkpointAt = now;
  s.lastHeartbeatAt = now;
  const lease = topUp(s, acct, LEASE_SECONDS);
  if (lease === 0) return settle(tx, acct, s, "insufficient_credits", "no_time", now, now);
  s.status = "active";
  s.leaseUntil = new Date(now.getTime() + lease * 1000);
  await saveAccount(tx, acct, now);
  await saveSession(tx, s, now);
}

async function close(tx: Db, acct: Account, s: Session, reason: string, now: Date) {
  if (s.status === "active") charge(s, s.leaseUntil && s.leaseUntil < now ? s.leaseUntil : now);
  await settle(tx, acct, s, s.status === "pending" ? "terminated" : "completed", reason, now, now);
}

/** The user's balance and open session, after closing anything abandoned. */
export async function getState(db: Db, userId: string, now?: Date): Promise<{ availableSeconds: number; session: SessionView | null }> {
  const [open] = await db
    .select()
    .from(schema.gameSessions)
    .where(and(eq(schema.gameSessions.userId, userId), sql`${schema.gameSessions.status} in ('pending', 'active', 'paused')`))
    .limit(1);
  const t = now ?? new Date();
  if (open && !isStale(open, t)) {
    const [acct] = await db.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, userId)).limit(1);
    return { availableSeconds: acct?.availableSeconds ?? 0, session: view(open, acct ?? { availableSeconds: 0 }, t) };
  }
  if (!open) {
    const [acct] = await db.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, userId)).limit(1);
    return { availableSeconds: acct?.availableSeconds ?? 0, session: null };
  }
  return inTx(db, now, async (tx, now) => {
    const acct = await lockAccount(tx, userId);
    const still = await settleStale(tx, acct, now);
    return { availableSeconds: acct.availableSeconds, session: still[0] ? view(still[0], acct, now) : null };
  });
}

/** Closes every abandoned session (for a scheduled job; requests also do it per user). */
export async function sweepStale(db: Db, now?: Date): Promise<number> {
  const t = now ?? (await dbNow(db));
  const candidates = await db
    .selectDistinct({ userId: schema.gameSessions.userId })
    .from(schema.gameSessions)
    .where(
      sql`(${schema.gameSessions.status} = 'pending' and ${schema.gameSessions.createdAt} < ${new Date(t.getTime() - LOAD_TIMEOUT_SECONDS * 1000)})
       or (${schema.gameSessions.status} = 'active' and ${schema.gameSessions.leaseUntil} < ${t})
       or (${schema.gameSessions.status} = 'paused' and ${schema.gameSessions.updatedAt} < ${new Date(t.getTime() - PAUSE_TIMEOUT_SECONDS * 1000)})`,
    );
  for (const { userId } of candidates) await getState(db, userId, t);
  return candidates.length;
}
