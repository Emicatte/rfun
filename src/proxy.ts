import { type NextRequest, NextResponse } from "next/server";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, LOCALE_PARAM } from "@/i18n/config";
import { trustedFrameOrigins } from "@/server/launch";

// Games served by the separate games host are framed from these origins only.
const frameSources = ["'self'", ...trustedFrameOrigins()].join(" ");

/**
 * Per-request nonce CSP for every rendered page. Scripts must carry the nonce ('strict-dynamic'
 * lets Next's own chunks load); styles allow inline attributes because React renders style="".
 */
export function proxy(request: NextRequest) {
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
    "form-action 'self'",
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

export const config = {
  matcher: [
    {
      source: "/((?!api|auth|play|_next/static|_next/image|media|embed/|favicon|icon).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
