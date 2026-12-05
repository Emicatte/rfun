# Access to game files: map and options

No web protection stops a player from copying and running a game that their browser has already
downloaded in full. The aim is narrower: Rfun should not hand a game to someone without a valid
session, and copying should take deliberate effort rather than a shared link.

## What is served today (games host, `rworld-games.vercel.app`, static)

| File | Example | Size | Cached | Gated |
|---|---|---|---|---|
| Player page | `/player.html` | few KB | yes | no (harmless without the files below) |
| Player script | `/player.js` | ~30 KB | yes | no |
| Unity loader | `/<id>/Build/<name>.loader.js` | 17–46 KB, generic | yes | no |
| Engine (framework) | `/<id>/Build/<name>.framework.js.{br,gz}` | 74–129 KB | per grant URL | **yes, when `GAME_GRANT_SECRET` is set** |
| WebAssembly | `.wasm.{br,gz}` | 5.6–16 MB | yes | no |
| Data | `.data.{br,gz}` | 3.5–36 MB | yes (also Unity's IndexedDB cache) | no |
| Streaming assets | `/<id>/StreamingAssets/…` | small | yes | no |
| Ring Shift page and style | portal `/embed/ring-shift/{index.html,boot.js,style.css}` | small | yes | no |
| Ring Shift engine | portal `/embed/ring-shift/game.js` | 11 KB | per grant URL | **yes, when game time is on and the title is METERED** (`src/proxy.ts`) |

There is no service worker. Files are served with `Content-Encoding` set by the host; Unity's loader
does not use HTTP Range requests, so gating does not have to support them.

## Options

| Option | What it protects | Fit with Vercel and Unity | Cost | Verdict |
|---|---|---|---|---|
| A. Authenticated launch page | Only the HTML; the build files stay public | Easy | none | Weak alone |
| B. Signed short-lived grant on the engine file (implemented) | A build cannot start from a bare URL; the grant is per session, per game, 5 min | Query string on one small file; big files keep their cache | `middleware.js` runs on every `/Build/` request (about 4 per game load) and checks only the framework | **Use now** (middleware verified on a preview; refusal on Vercel still to be tried with the secret set) |
| B+. Signed grant on every build file via a cookie | All files, cache keys unchanged | Needs the games host on a sub-domain of rfun.io (`games.rfun.io`) so the cookie is first-party; third-party cookies in iframes are blocked by Safari | proxy invocation per file (~5 per load) | **Next step** |
| C. Private storage + short-lived URLs (S3/R2 presigned) | All files | Presigned URLs change per session: 9–52 MB re-downloaded every session, Unity cache useless | storage + egress, slower loads | No |
| D. CDN with token auth (Cloudflare signed tokens, CloudFront signed cookies) | All files at the edge | Works with cookies on a sub-domain | new provider, more setup | Only if B+ is not enough |
| E. Server-side session validation | The game's actions, not its files | Only for games with a server (SCRAPLINE dedicated server) | integration work | For SCRAPLINE (see GAME_TIME_SCRAPLINE.md) |

A Vercel proxy that streams every Unity file was rejected: 9–52 MB per load through functions costs bandwidth and duration on every play, adds latency, and gains nothing over B+ (where the proxy
only checks and lets the static file through).

## Residual

- Files fetched once can be saved and run offline: inherent to client-side games.
- Until `GAME_GRANT_SECRET` and `GAME_GRANT_REQUIRED=1` are set on the games-host project, Vercel
  checks nothing: the middleware lets every file through. It loads and serves files on the
  feat/game-time preview (2026-12-05); a forged grant has not been tried there yet.
- WASM and data stay public until B+.

## Grant review (V3)

Checked on the local games host with `GAME_GRANT_SECRET` and `GAME_GRANT_REQUIRED=1`
(`scripts/game-time-grant-check.ts`, which can run against staging too), and in unit tests
(`tests/unit/game-time-grants.test.ts`, `tests/unit/game-time.test.ts`).

| Case | Result | Kind |
| --- | --- | --- |
| No grant, forged, other secret, other game, expired | 403, `no-store` | Enforced |
| Valid grant | 200, `no-cache`: the browser revalidates, so a cached copy is not reused after expiry | Enforced |
| `GAME_GRANT_REQUIRED=1` without a usable secret | 503 on engine files | Fails closed (fixed in V3) |
| Same grant used 10 times at once, or by another person | All 200 until it expires | Limit: a grant is a bearer token for 5 minutes; it is not tied to the browser (the games host never sees the portal's cookie) |
| Grant of a session that has ended, been replaced or run out of time | Still valid until its 5 minutes end | Correctable in part: a shorter TTL (60 s would cover the engine download, which starts right after the loader) narrows the window; checking the session from the games host would need a call to the portal per load. Not changed: measure download start times on slow phones in staging first |
| CDN cache | Middleware runs before Vercel serves the static file; refusals are `no-store` | To confirm on staging with the secret set |
| Grant in logs, analytics, referrers | Games host sends `Referrer-Policy: no-referrer`; the portal sends only its origin; no analytics on either; CSP blocks third-party calls from builds. Request logs (Vercel, log drains) contain URLs, so a grant can appear there for its 5 minutes | Acceptable |
| Ring Shift (embedded on the portal, not on the games host) | Was not covered: its files were public and `/embed/ring-shift/index.html` played without a session. Now `index.html` loads `boot.js`, which passes the grant to `game.js`; `src/proxy.ts` checks it when game time is on and the title is METERED | Fixed in V3 |
| Coverage | 36 Unity builds: all engine files match the gated pattern `/<id>/Build/*.framework.js(.gz/.br/.unityweb)`; Ring Shift: `game.js`. SCRAPLINE and Rfun Studio are FREE (external sites) | Complete for METERED titles |

What no grant can prevent: a player who downloads the files during a valid session (or copies them
from the browser cache) can run the game later without Rfun. Gating makes that a deliberate act, not
a shared link.

## Grant lifetime, measured (V4)

`tests/e2e/grant-timing.spec.ts` (Chromium, DevTools network emulation, local games host): time from
the session-start response (grant signed) to each request for the engine file. The grant is checked
once per request, when it starts; a download under way is not cut when the grant expires.

| Network (down / up / round trip) | Puzzle Match (48 MB) | Tile Match (36 MB) | Arrow Escape (12 MB) |
| --- | --- | --- | --- |
| Unthrottled | 0.14 s and 0.22 s (two requests); ready 2.0 s | 0.13 s; ready 2.6 s | 0.11 s; ready 1.5 s |
| Fast 4G (9 / 1.5 Mbit/s, 60 ms) | 0.35 s; ready 50 s | — | — |
| Slow 4G (1.6 / 0.75 Mbit/s, 150 ms) | 1.07 s | 1.06 s | 0.97 s |
| Slow 3G (400 / 400 kbit/s, 400 ms) | 3.9 s and 9.7 s (two requests) | 3.5 s | 3.3 s |

No `Range` request was made for an engine file; Puzzle Match asks for its engine twice (the second
right after the first finishes). Each session gets a new grant, so the engine URL changes per session
and the browser never serves an engine file across sessions from its cache; CDN responses to refused
requests are `no-store`. With 5 minutes the margin over the slowest case is about 30×; 60 s would
still be 6×. Proposal (not applied): 60 s after the same measurement on real phones in staging
(docs/GAME_TIME_MANUAL_TESTS.md, Puzzle Match on mobile data). A separate "download" authorization
is not needed: the grant already authorizes only the start of a download, and the session itself is
authorized by the heartbeats, so asset requests never touch the database.
