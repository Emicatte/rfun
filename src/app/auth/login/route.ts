import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { client, getOidcConfig, oidcSettings } from "@/server/auth/oidc";
import { cookieOptions, TX_COOKIE } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { appOrigin, clientIp } from "@/server/http";
import { safeReturnTo } from "@/server/launch";
import { rateLimit, tooMany } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const rl = await rateLimit(`login:${clientIp(req)}`, 20, 60);
  if (!rl.ok) return tooMany(rl.resetSeconds);

  const settings = oidcSettings();
  const returnTo = safeReturnTo(new URL(req.url).searchParams.get("returnTo"));
  if (!settings) {
    return NextResponse.redirect(new URL(`/signin-unavailable?returnTo=${encodeURIComponent(returnTo)}`, appOrigin(req)), 303);
  }

  let config;
  try {
    config = await getOidcConfig(settings);
  } catch {
    return NextResponse.redirect(new URL("/signin-unavailable?reason=provider", appOrigin(req)), 303);
  }

  const id = randomBytes(24).toString("base64url");
  const state = client.randomState();
  const nonce = client.randomNonce();
  const codeVerifier = client.randomPKCECodeVerifier();
  const db = await getDb();
  await db.insert(schema.authTransactions).values({
    id,
    state,
    nonce,
    codeVerifier,
    returnTo,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const authUrl = client.buildAuthorizationUrl(config, {
    redirect_uri: `${appOrigin(req)}/auth/callback`,
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
  });

  const res = NextResponse.redirect(authUrl, 303);
  res.cookies.set(TX_COOKIE, id, cookieOptions(600));
  return res;
}
