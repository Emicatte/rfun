// Vercel routing proxy for the games host: the production counterpart of the check in serve.mjs.
// NOT ACTIVE. It runs only once vercel.json points at it ("proxy": {"entrypoint": ...}, see
// games-host/README.md) and has not been tried on Vercel yet: enable it on a preview deployment
// first, with GAME_GRANT_SECRET set on the games-host project.
import { checkRequest } from "../grant.mjs";

export default async function proxy(request) {
  const refused = await checkRequest(new URL(request.url), process.env);
  if (refused) {
    return new Response(`Play grant ${refused.reason}\n`, { status: refused.status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
  }
  // Continue to the static file (what next() from @vercel/functions returns).
  return new Response(null, { headers: { "x-middleware-next": "1" } });
}
