import { and, desc, eq, sql } from "drizzle-orm";
import { type Db, schema } from "../db";
import { flag, welcomeSeconds } from "./config";

export type Account = typeof schema.gameTimeAccounts.$inferSelect;
export type LedgerEntry = typeof schema.gameTimeLedger.$inferSelect;
type LedgerType = schema.LedgerType;

/** Server time from the database: one clock for every instance. */
export async function dbNow(db: Db): Promise<Date> {
  const res = (await db.execute(sql`select clock_timestamp() as now`)) as unknown as { rows: { now: string | Date }[] };
  return new Date(res.rows[0]!.now);
}

/** Locks the account row for the rest of the transaction, creating it the first time. */
export async function lockAccount(tx: Db, userId: string): Promise<Account> {
  const select = () => tx.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, userId)).for("update");
  const [acct] = await select();
  if (acct) return acct;
  await tx.insert(schema.gameTimeAccounts).values({ userId }).onConflictDoNothing();
  const [created] = await select();
  return created!;
}

const RETRYABLE = new Set(["40001", "40P01"]); // serialization failure, deadlock detected

function pgCode(err: unknown): string | undefined {
  for (let e = err as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) if (typeof e.code === "string") return e.code;
  return undefined;
}

/**
 * A game-time transaction: bounded waits (a lock held too long fails fast instead of piling up
 * requests and connections), one retry after a deadlock or serialization failure, and the
 * database clock unless the caller passes one (tests).
 */
export async function inTx<T>(db: Db, now: Date | undefined, fn: (tx: Db, now: Date) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.transaction(async (raw) => {
        const tx = raw as unknown as Db;
        // Transaction-scoped (works through transaction poolers), one round trip.
        await tx.execute(
          sql`select set_config('lock_timeout', '3s', true), set_config('statement_timeout', '8s', true), set_config('idle_in_transaction_session_timeout', '15s', true)`,
        );
        return fn(tx, now ?? (await dbNow(tx)));
      });
    } catch (err) {
      if (attempt < 1 && RETRYABLE.has(pgCode(err) ?? "")) continue;
      throw err;
    }
  }
}

/**
 * Connection-level failures: server unreachable or refusing connections, pool unable to connect,
 * connection dropped. Game time is then unavailable (closed), never free.
 */
const UNREACHABLE = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "57P01", "57P02", "57P03", "53300"]);

export function isUnavailable(err: unknown): boolean {
  for (let e = err as { code?: unknown; syscall?: unknown; message?: unknown; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.syscall === "connect") return true; // any failure to open the socket (TCP or Unix)
    if (typeof e.code === "string" && (UNREACHABLE.has(e.code) || e.code.startsWith("08"))) return true;
    if (typeof e.message === "string" && /timeout exceeded when trying to connect|Connection terminated|connection error and is not queryable/i.test(e.message)) return true;
  }
  return false;
}

/** True for errors that mean "busy, try again" (lock or statement timeout, deadlock). */
export function isBusy(err: unknown): boolean {
  const code = pgCode(err);
  return code === "55P03" || code === "57014" || RETRYABLE.has(code ?? "");
}

export async function saveAccount(tx: Db, acct: Account, now: Date) {
  const { userId, ...rest } = acct;
  await tx
    .update(schema.gameTimeAccounts)
    .set({ ...rest, updatedAt: now })
    .where(eq(schema.gameTimeAccounts.userId, userId));
}

const TOTAL: Partial<Record<LedgerType, keyof Account>> = {
  PARTNER_CREDIT: "partnerSeconds",
  DIRECT_PURCHASE: "purchasedSeconds",
  PROMOTIONAL_CREDIT: "promotionalSeconds",
  LOYALTY_REWARD: "loyaltySeconds",
};
const CREDIT_TYPES = new Set<LedgerType>(["PARTNER_CREDIT", "DIRECT_PURCHASE", "PROMOTIONAL_CREDIT", "LOYALTY_REWARD"]);
const REMOVAL_TYPES = new Set<LedgerType>(["REFUND", "REVERSAL"]);

export class LedgerError extends Error {
  constructor(public code: "invalid_amount" | "disabled" | "internal_type") {
    super(code);
  }
}

export type EntryInput = {
  userId: string;
  type: LedgerType;
  /**
   * Credits: seconds to add (> 0). REFUND / REVERSAL: seconds to remove (> 0); never more than is
   * available (the balance cannot go negative), the rest is recorded as a shortfall.
   * ADMIN_ADJUSTMENT: signed.
   */
  seconds: number;
  source: string;
  externalRef?: string | null;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
};

export type EntryResult =
  | { status: "applied"; entry: LedgerEntry; shortfall: number }
  | { status: "duplicate"; entry: LedgerEntry | null }
  | { status: "nothing_to_remove"; shortfall: number };

/**
 * Applies one movement inside the caller's transaction: account locked, entry written, totals and
 * balance updated together. A repeated idempotency key changes nothing. Game consumption is not
 * accepted here: only settled sessions write it (sessions.ts).
 */
/** Ledger `source` of the welcome credit (welcome.ts). */
export const WELCOME_SOURCE = "welcome";

export async function applyEntry(tx: Db, input: EntryInput, now: Date): Promise<EntryResult> {
  if (!Number.isSafeInteger(input.seconds) || input.seconds === 0) throw new LedgerError("invalid_amount");
  if (input.type === "GAME_TIME_CONSUMPTION") throw new LedgerError("internal_type");
  if (CREDIT_TYPES.has(input.type) && input.seconds < 0) throw new LedgerError("invalid_amount");
  if (REMOVAL_TYPES.has(input.type) && input.seconds < 0) throw new LedgerError("invalid_amount");
  // Promotions stay off; the one exception is the welcome credit while GAME_TIME_WELCOME_SECONDS is set.
  const welcome = input.source === WELCOME_SOURCE && input.idempotencyKey === `welcome:${input.userId}` && input.seconds === welcomeSeconds();
  if (input.type === "PROMOTIONAL_CREDIT" && !flag("GAME_TIME_PROMOTIONS") && !welcome) throw new LedgerError("disabled");
  if (input.type === "LOYALTY_REWARD" && !flag("GAME_TIME_LOYALTY")) throw new LedgerError("disabled");

  const acct = await lockAccount(tx, input.userId);
  const [existing] = await tx.select().from(schema.gameTimeLedger).where(eq(schema.gameTimeLedger.idempotencyKey, input.idempotencyKey)).limit(1);
  if (existing) return { status: "duplicate", entry: existing };

  let amount = input.seconds;
  let shortfall = 0;
  if (REMOVAL_TYPES.has(input.type) || (input.type === "ADMIN_ADJUSTMENT" && amount < 0)) {
    const want = Math.abs(amount);
    const take = Math.min(want, acct.availableSeconds);
    shortfall = want - take;
    if (take === 0) return { status: "nothing_to_remove", shortfall };
    amount = -take;
  }

  acct.availableSeconds += amount;
  const total = TOTAL[input.type];
  if (total) (acct[total] as number) += amount;
  if (REMOVAL_TYPES.has(input.type)) acct.revokedSeconds += -amount;
  if (input.type === "ADMIN_ADJUSTMENT") acct.adjustedSeconds += amount;

  const [entry] = await tx
    .insert(schema.gameTimeLedger)
    .values({
      userId: input.userId,
      type: input.type,
      amountSeconds: amount,
      balanceAfter: acct.availableSeconds,
      source: input.source,
      externalRef: input.externalRef ?? null,
      idempotencyKey: input.idempotencyKey,
      metadata: shortfall ? { ...input.metadata, shortfallSeconds: shortfall } : (input.metadata ?? null),
      createdAt: now,
    })
    .onConflictDoNothing({ target: schema.gameTimeLedger.idempotencyKey })
    .returning();
  if (!entry) {
    const [dup] = await tx.select().from(schema.gameTimeLedger).where(eq(schema.gameTimeLedger.idempotencyKey, input.idempotencyKey)).limit(1);
    return { status: "duplicate", entry: dup ?? null };
  }
  await saveAccount(tx, acct, now);
  return { status: "applied", entry, shortfall };
}

/** applyEntry in its own transaction, with the database clock. */
export async function postEntry(db: Db, input: EntryInput, now?: Date): Promise<EntryResult> {
  return inTx(db, now, (tx, now) => applyEntry(tx, input, now));
}

/** Writes a settled session's consumption (sessions.ts holds the account lock). */
export async function insertConsumption(tx: Db, acct: Account, session: { id: string; productSlug: string }, seconds: number, now: Date) {
  const [entry] = await tx
    .insert(schema.gameTimeLedger)
    .values({
      userId: acct.userId,
      type: "GAME_TIME_CONSUMPTION",
      amountSeconds: -seconds,
      balanceAfter: acct.availableSeconds,
      source: "game_session",
      externalRef: session.productSlug,
      idempotencyKey: `session:${session.id}`,
      sessionId: session.id,
      createdAt: now,
    })
    .returning();
  return entry!;
}

export type Balance = Pick<
  Account,
  "availableSeconds" | "reservedSeconds" | "purchasedSeconds" | "partnerSeconds" | "promotionalSeconds" | "loyaltySeconds" | "consumedSeconds" | "revokedSeconds" | "adjustedSeconds"
> & { updatedAt: Date | null };

const EMPTY: Balance = {
  availableSeconds: 0,
  reservedSeconds: 0,
  purchasedSeconds: 0,
  partnerSeconds: 0,
  promotionalSeconds: 0,
  loyaltySeconds: 0,
  consumedSeconds: 0,
  revokedSeconds: 0,
  adjustedSeconds: 0,
  updatedAt: null,
};

export async function getBalance(db: Db, userId: string): Promise<Balance> {
  const [acct] = await db.select().from(schema.gameTimeAccounts).where(eq(schema.gameTimeAccounts.userId, userId)).limit(1);
  return acct ?? EMPTY;
}

/** Total credited, for display: every positive movement (consumed time is never part of it). */
export function creditedSeconds(b: Balance): number {
  return b.purchasedSeconds + b.partnerSeconds + b.promotionalSeconds + b.loyaltySeconds;
}

export async function listLedger(db: Db, userId: string, limit = 50): Promise<LedgerEntry[]> {
  return db
    .select()
    .from(schema.gameTimeLedger)
    .where(eq(schema.gameTimeLedger.userId, userId))
    .orderBy(desc(schema.gameTimeLedger.createdAt), desc(schema.gameTimeLedger.id))
    .limit(limit);
}

export type Reconciliation = { ok: boolean; problems: string[]; ledgerSum: number; available: number; reserved: number; held: number };

/**
 * Checks one user's books: available + reserved = sum of the ledger; reserved = what the open
 * session holds; every per-source total = the sum of its entries.
 */
export async function reconcile(db: Db, userId: string): Promise<Reconciliation> {
  const b = await getBalance(db, userId);
  const rows = (await db
    .select({ type: schema.gameTimeLedger.type, sum: sql<string>`coalesce(sum(${schema.gameTimeLedger.amountSeconds}), 0)` })
    .from(schema.gameTimeLedger)
    .where(eq(schema.gameTimeLedger.userId, userId))
    .groupBy(schema.gameTimeLedger.type)) as { type: LedgerType; sum: string }[];
  const by = (t: LedgerType) => Number(rows.find((r) => r.type === t)?.sum ?? 0);
  const ledgerSum = rows.reduce((n, r) => n + Number(r.sum), 0);
  const [open] = await db
    .select({ held: sql<string>`coalesce(sum(${schema.gameSessions.heldSeconds}), 0)` })
    .from(schema.gameSessions)
    .where(and(eq(schema.gameSessions.userId, userId), sql`${schema.gameSessions.status} in ('pending', 'active', 'paused')`));
  const held = Number(open?.held ?? 0);

  const problems: string[] = [];
  if (b.availableSeconds + b.reservedSeconds !== ledgerSum) problems.push(`available+reserved ${b.availableSeconds + b.reservedSeconds} ≠ ledger ${ledgerSum}`);
  if (b.reservedSeconds !== held) problems.push(`reserved ${b.reservedSeconds} ≠ held by open session ${held}`);
  const pairs: [LedgerType, number][] = [
    ["PARTNER_CREDIT", b.partnerSeconds],
    ["DIRECT_PURCHASE", b.purchasedSeconds],
    ["PROMOTIONAL_CREDIT", b.promotionalSeconds],
    ["LOYALTY_REWARD", b.loyaltySeconds],
    ["GAME_TIME_CONSUMPTION", -b.consumedSeconds],
    ["ADMIN_ADJUSTMENT", b.adjustedSeconds],
  ];
  for (const [t, v] of pairs) if (by(t) !== v) problems.push(`${t} ledger ${by(t)} ≠ total ${v}`);
  if (-(by("REFUND") + by("REVERSAL")) !== b.revokedSeconds) problems.push(`revoked ${b.revokedSeconds} ≠ ledger`);
  return { ok: problems.length === 0, problems, ledgerSum, available: b.availableSeconds, reserved: b.reservedSeconds, held };
}
