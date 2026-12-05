import { type NextRequest, NextResponse } from "next/server";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, LOCALE_PARAM } from "@/i18n/config";
import { contentPolicy, gameTimeState, grantSecret, OPT_IN_COOKIE, productionGaps } from "@/server/game-time/config";
import { embedEngineGame, verifyGrant } from "@/server/game-time/grant";
import { trustedFrameOrigins } from "@/server/launch";

// Games served by the separate games host are framed from these origins only.
const frameSources = ["'self'", ...trustedFrameOrigins()].join(" ");

/**
 * Per-request nonce CSP for every rendered page. Scripts must carry the nonce ('strict-dynamic'
 * lets Next's own chunks load); styles allow inline attributes because React renders style="".
 */
export function proxy(request: NextRequest) {
  const embedded = embedEngineGame(request.nextUrl.pathname);
  if (embedded) return embedGate(request, embedded);

  // ?lang=xx (the language menu's links): remember the choice, then show the same page without it.
  const lang = request.nextUrl.searchParams.get(LOCALE_PARAM);
  if (lang !== null) {
    const clean = request.nextUrl.clone();
    clean.searchParams.delete(LOCALE_PARAM);
    const res = NextResponse.redirect(clean, 303);
    if (isLocale(lang)) {
      res.cookies.set(LOCALE_COOKIE, lang, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax", secure: process.env.NODE_ENV === "production", httpOnly: true });
    }
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  // "Sign out" is a form POST that ends with a redirect to the identity provider's logout endpoint
  // (RP-initiated logout, on the issuer's origin): form-action must allow that origin.
  const idp = issuerOrigin(process.env.OIDC_ISSUER);
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self'",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    `frame-src ${frameSources}`,
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self'${idp ? ` ${idp}` : ""}`,
    "frame-ancestors 'self'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

function issuerOrigin(issuer: string | undefined): string {
  try {
    return issuer ? new URL(issuer).origin : "";
  } catch {
    return "";
  }
}

/**
 * game.js of a game embedded from /embed/<game>/: with game time on and the title METERED it is
 * served only with a valid play grant from the portal (same rules as the games host's engine files).
 * Game time off: served as today. Switched on but unable to run: refused (fails closed).
 */
function embedGate(request: NextRequest, game: string) {
  const refuse = (status: number, reason: string) =>
    new NextResponse(`Play grant ${reason}\n`, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
  let state = gameTimeState(request.cookies.get(OPT_IN_COOKIE)?.value);
  if (state === "on" && productionGaps().length) state = "unavailable";
  if (state === "off") return NextResponse.next();
  const policy = contentPolicy({ slug: game, launchMode: "embed", type: "game" });
  if (policy === "FREE") return NextResponse.next();
  if (policy === "DISABLED") return refuse(404, "disabled");
  if (state === "unavailable") return refuse(503, "unavailable");
  const secret = grantSecret();
  if (!secret) return NextResponse.next(); // development without a secret: nothing to check against (production requires one)
  const check = verifyGrant(request.nextUrl.searchParams.get("grant"), game, secret);
  if (check.ok) return NextResponse.next();
  // Reason and game only: never the grant itself.
  console.warn(JSON.stringify({ level: "warn", msg: "grant_rejected", host: "portal", game, reason: check.reason }));
  return refuse(403, check.reason);
}

export const config = {
  matcher: [
    "/embed/:game/game.js",
    {
      source: "/((?!api|auth|play|_next/static|_next/image|media|embed/|favicon|icon).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
