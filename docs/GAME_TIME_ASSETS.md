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
| Ring Shift | portal `/embed/ring-shift/*` | small | yes | no |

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
