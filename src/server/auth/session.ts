import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { type Db, schema } from "../db";
import { sha256 } from "../http";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-rw_session" : "rw_session";
export const TX_COOKIE = process.env.NODE_ENV === "production" ? "__Host-rw_oidc_tx" : "rw_oidc_tx";
export const SESSION_TTL_DAYS = 14;
const TOUCH_MS = 10 * 60 * 1000;

export type User = typeof schema.users.$inferSelect;

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

/** Opaque 256-bit token in the cookie; only its SHA-256 is stored. */
export async function createSession(db: Db, userId: string): Promise<{ token: string; maxAge: number }> {
  const token = newToken();
  const maxAge = SESSION_TTL_DAYS * 24 * 3600;
  await db.insert(schema.sessions).values({
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + maxAge * 1000),
  });
  return { token, maxAge };
}

export async function resolveSession(db: Db, token: string | undefined): Promise<User | null> {
  if (!token || token.length > 100) return null;
  const now = new Date();
  const [row] = await db
    .select({ session: schema.sessions, user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, sha256(token)), isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, now)))
    .limit(1);
  if (!row) return null;
  if (now.getTime() - row.session.lastSeenAt.getTime() > TOUCH_MS) {
    await db.update(schema.sessions).set({ lastSeenAt: now }).where(eq(schema.sessions.id, row.session.id));
  }
  return row.user;
}

export async function revokeSession(db: Db, token: string | undefined) {
  if (!token) return;
  await db.update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.tokenHash, sha256(token)));
}

export async function purgeExpired(db: Db) {
  const now = new Date();
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, now));
  await db.delete(schema.authTransactions).where(lt(schema.authTransactions.expiresAt, now));
}

/** Admins come from ADMIN_EMAILS, and only for an e-mail the identity provider has verified. */
export function roleFor(email: string | null | undefined, verified: boolean, env: Record<string, string | undefined> = process.env): "admin" | "user" {
  if (!email || !verified) return "user";
  const admins = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase()) ? "admin" : "user";
}

export async function upsertUser(
  db: Db,
  claims: { iss: string; sub: string; email?: string | null; email_verified?: boolean; name?: string | null },
): Promise<User> {
  const verified = claims.email_verified === true;
  const values = {
    issuer: claims.iss,
    subject: claims.sub,
    email: claims.email ?? null,
    emailVerified: verified,
    displayName: claims.name ?? null,
    role: roleFor(claims.email, verified),
    lastLoginAt: new Date(),
  };
  const [user] = await db
    .insert(schema.users)
    .values(values)
    .onConflictDoUpdate({
      target: [schema.users.issuer, schema.users.subject],
      set: { email: values.email, emailVerified: values.emailVerified, displayName: values.displayName, role: values.role, lastLoginAt: values.lastLoginAt },
    })
    .returning();
  return user!;
}
