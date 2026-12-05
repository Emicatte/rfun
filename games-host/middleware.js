// Vercel Routing Middleware for the games host: the production counterpart of the check in
// serve.mjs. It runs only for engine files (matcher) and does nothing unless GAME_GRANT_SECRET is
// set on this project; returning nothing lets the request through to the static file.
import { checkRequest } from "./grant.mjs";

export const config = { matcher: "/:game/Build/:file*" };

export default async function middleware(request) {
  const refused = await checkRequest(new URL(request.url), process.env);
  if (refused) {
    return new Response(`Play grant ${refused.reason}\n`, {
      status: refused.status,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
