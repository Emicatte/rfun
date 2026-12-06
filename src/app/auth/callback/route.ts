import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { audit } from "@/server/audit";
import { client, getOidcConfig, oidcSettings } from "@/server/auth/oidc";
import { cookieOptions, createSession, purgeExpired, revokeSession, SESSION_COOKIE, TX_COOKIE, upsertUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { appOrigin } from "@/server/http";
import { grantWelcome } from "@/server/game-time/welcome";

export const dynamic = "force-dynamic";

function fail(req: Request, reason: string, cause?: unknown) {
  // Reason and error class only: never the code, tokens or claims.
  const error = cause instanceof Error ? `${cause.name}: ${(cause as { code?: string }).code ?? cause.message.slice(0, 120)}` : undefined;
  console.warn(JSON.stringify({ level: "warn", msg: "auth_callback_failed", reason, error }));
  const res = NextResponse.redirect(new URL(`/signin-unavailable?reason=${reason}`, appOrigin(req)), 303);
  res.cookies.set(TX_COOKIE, "", cookieOptions(0));
  return res;
}

export async function GET(req: Request) {
  const settings = oidcSettings();
  if (!settings) return fail(req, "config");
  const jar = await cookies();
  const txId = jar.get(TX_COOKIE)?.value;
  if (!txId) return fail(req, "expired");

  const db = await getDb();
  // Single use: the transaction row is deleted whatever happens next.
  const [tx] = await db.delete(schema.authTransactions).where(eq(schema.authTransactions.id, txId)).returning();
  if (!tx || tx.expiresAt.getTime() < Date.now()) return fail(req, "expired");

  // Rebuild the callback URL on our public origin (the request may arrive through a proxy).
  const incoming = new URL(req.url);
  const callbackUrl = new URL(`${appOrigin(req)}/auth/callback${incoming.search}`);

  let claims;
  let profile: Record<string, unknown> = {};
  try {
    const config = await getOidcConfig(settings);
    const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: tx.codeVerifier,
      expectedState: tx.state,
      expectedNonce: tx.nonce,
      idTokenExpected: true,
    });
    claims = tokens.claims();
    if (!claims?.sub) return fail(req, "denied");
    // Many providers put e-mail and name only in UserInfo, not in the ID token.
    if (config.serverMetadata().userinfo_endpoint) {
      profile = await client.fetchUserInfo(config, tokens.access_token, claims.sub);
    }
  } catch (err) {
    return fail(req, "denied", err);
  }
  if (!claims?.sub) return fail(req, "denied");
  const pick = (k: string) => (claims[k] !== undefined ? claims[k] : profile[k]);

  const user = await upsertUser(db, {
    iss: claims.iss,
    sub: claims.sub,
    email: typeof pick("email") === "string" ? (pick("email") as string) : null,
    email_verified: pick("email_verified") === true,
    name: typeof pick("name") === "string" ? (pick("name") as string) : null,
  });
  // A new login always gets a new session token; the one this browser held before (if any) is
  // revoked, so a token planted or copied before the login is worth nothing after it.
  await revokeSession(db, jar.get(SESSION_COOKIE)?.value);
  const session = await createSession(db, user.id);
  await audit(db, { actor: user.id, action: "auth.login", data: { issuer: claims.iss } });
  // The temporary welcome credit (GAME_TIME_WELCOME_SECONDS). Never blocks a sign-in.
  try {
    if ((await grantWelcome(db, user)) === "applied") console.info(JSON.stringify({ level: "info", msg: "game_time_welcome", user: user.id }));
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "game_time_welcome_failed", error: err instanceof Error ? err.message : String(err) }));
  }
  if (Math.random() < 0.05) await purgeExpired(db);

  const res = NextResponse.redirect(new URL(tx.returnTo, appOrigin(req)), 303);
  res.cookies.set(TX_COOKIE, "", cookieOptions(0));
  res.cookies.set(SESSION_COOKIE, session.token, cookieOptions(session.maxAge));
  return res;
}
