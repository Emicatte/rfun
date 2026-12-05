import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { client, getOidcConfig, oidcSettings } from "@/server/auth/oidc";
import { cookieOptions, revokeSession, SESSION_COOKIE } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { appOrigin, problem, sameOrigin } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * POST only, same-origin only: a cross-site page cannot sign people out. The portal session is
 * revoked first; then, when the identity provider publishes an end_session_endpoint (OIDC
 * RP-Initiated Logout), the browser is sent there so the provider's own session ends too and the
 * next "Sign in" on a shared device asks for credentials again. It comes back to APP_ORIGIN/ (which
 * the provider must list as an allowed logout URL). Without that endpoint: local sign-out only.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return problem(403, "bad_origin", "Cross-origin request refused");
  const jar = await cookies();
  await revokeSession(await getDb(), jar.get(SESSION_COOKIE)?.value);
  let to = new URL("/", appOrigin(req));
  const settings = oidcSettings();
  if (settings) {
    try {
      const config = await getOidcConfig(settings);
      if (config.serverMetadata().end_session_endpoint) {
        to = client.buildEndSessionUrl(config, { post_logout_redirect_uri: `${appOrigin(req)}/` });
      }
    } catch {
      // Provider unreachable: the portal session is already gone; sign out locally.
    }
  }
  const res = NextResponse.redirect(to, 303);
  res.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
  return res;
}
