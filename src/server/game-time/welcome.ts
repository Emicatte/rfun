import { and, eq } from "drizzle-orm";
import { type Db, schema } from "../db";
import { welcomeSeconds } from "./config";
import { postEntry, WELCOME_SOURCE } from "./ledger";

export type WelcomeResult = "applied" | "already" | "unverified" | "off";

const key = (userId: string) => `welcome:${userId}`;

/**
 * The welcome credit (GAME_TIME_WELCOME_SECONDS): once per account, only for a verified e-mail.
 * Called after each sign-in, so an account verified after signing up gets it at its next sign-in.
 * Idempotent by ledger key: signing in again, or two sign-ins at once, never credit twice.
 */
export async function grantWelcome(db: Db, user: { id: string; emailVerified: boolean }, env = process.env, now?: Date): Promise<WelcomeResult> {
  const seconds = welcomeSeconds(env);
  if (!seconds) return "off";
  if (!user.emailVerified) return "unverified";
  const r = await postEntry(
    db,
    { userId: user.id, type: "PROMOTIONAL_CREDIT", seconds, source: WELCOME_SOURCE, idempotencyKey: key(user.id), metadata: { reason: "welcome", seconds } },
    now,
  );
  return r.status === "applied" ? "applied" : "already";
}

/** Whether this account can still receive the welcome credit (the option is on and none was given). */
export async function welcomePending(db: Db, userId: string, env = process.env): Promise<boolean> {
  if (!welcomeSeconds(env)) return false;
  const [row] = await db
    .select({ id: schema.gameTimeLedger.id })
    .from(schema.gameTimeLedger)
    .where(and(eq(schema.gameTimeLedger.userId, userId), eq(schema.gameTimeLedger.idempotencyKey, key(userId))))
    .limit(1);
  return !row;
}
