// Vercel Routing Middleware for the games host: the production counterpart of the check in
// serve.mjs. It runs for files under /<game>/Build/ (matcher) and checks only engine files; it does
// nothing unless GAME_GRANT_SECRET or GAME_GRANT_REQUIRED is set on this project (see grant.mjs).
// Returning nothing lets the request through to the static file.
import { checkRequest } from "./grant.mjs";

export const config = { matcher: "/:game/Build/:file*" };

export default async function middleware(request) {
  const url = new URL(request.url);
  const refused = await checkRequest(url, process.env);
  if (refused) {
    // Reason and game only, never the grant or the secret; the portal's own preflight probe is not
    // logged, except when the games host itself is misconfigured (unset or short secret).
    const game = url.pathname.split("/")[1];
    if (refused.reason === "misconfigured") console.error(JSON.stringify({ level: "error", msg: "grant_misconfigured", host: "games", game, secret: refused.secret }));
    else if (game !== "grant-preflight") console.warn(JSON.stringify({ level: "warn", msg: "grant_rejected", host: "games", game, reason: refused.reason }));
    return new Response(`Play grant ${refused.reason}\n`, {
      status: refused.status,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
