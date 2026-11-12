import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { audit } from "@/server/audit";
import { client, getOidcConfig, oidcSettings } from "@/server/auth/oidc";
import { cookieOptions, createSession, purgeExpired, SESSION_COOKIE, TX_COOKIE, upsertUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { appOrigin } from "@/server/http";

export const dynamic = "force-dynamic";

function fail(req: Request, reason: string) {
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
  try {
    const config = await getOidcConfig(settings);
    const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: tx.codeVerifier,
      expectedState: tx.state,
      expectedNonce: tx.nonce,
      idTokenExpected: true,
    });
    claims = tokens.claims();
  } catch {
    return fail(req, "denied");
  }
  if (!claims?.sub) return fail(req, "denied");

  const user = await upsertUser(db, {
    iss: claims.iss,
    sub: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    email_verified: claims.email_verified === true,
    name: typeof claims.name === "string" ? claims.name : null,
  });
  const session = await createSession(db, user.id);
  await audit(db, { actor: user.id, action: "auth.login", data: { issuer: claims.iss } });
  if (Math.random() < 0.05) await purgeExpired(db);

  const res = NextResponse.redirect(new URL(tx.returnTo, appOrigin(req)), 303);
  res.cookies.set(TX_COOKIE, "", cookieOptions(0));
  res.cookies.set(SESSION_COOKIE, session.token, cookieOptions(session.maxAge));
  return res;
}
