# Game time: configuration manifest

Every environment variable game time reads, taken from the code (`grep process.env`), with where it
goes. Values are never written here. Staging means the Vercel **Preview** environment restricted to
the Git branch `feat/game-time`; production values stay as they are until the merge is approved.

Projects (team `emiliocatteddu-6382's projects`):

| Project | Id | Staging URL (branch alias, stable) |
| --- | --- | --- |
| `rworld-portal` | `prj_F7GAb3h085uAC5lBtldLfZh6Et1T` | `https://rworld-portal-git-feat-game-time-emiliocatteddu-6382s-projects.vercel.app` |
| `rworld-games` | `prj_1zORSoo8m4S8UBdcfHCYjVmoIgi2` | `https://rworld-games-git-feat-game-time-emiliocatteddu-6382s-projects.vercel.app` |

Vercel sets `NODE_ENV=production` for Preview builds too, so staging runs the production rules
(fail-closed checks, `__Host-` session cookie, https-only OIDC).

## rworld-portal

| Variable | Staging (Preview, branch feat/game-time) | Production today | Required with GAME_TIME=on | Format | What it does | Depends on | How to check | If missing or wrong |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GAME_TIME` | `on` | unset | — | `on`; off = unset, `off`, `false`, `0` | Switches metering on | All rows marked required | `GET /api/game-time` signed out: 401 (on), 404 (off), 503 (unavailable) | Unset: games free as today. Any other value: METERED titles "temporarily unavailable" |
| `DATABASE_URL` | Pooled connection string of the staging database | unset (showcase) | Yes | `postgres://…` (pooler host, `sslmode=require`) | Accounts, ledger, sessions, catalog, users | Migrations 0001–0002 (the build runs `npm run db:migrate`), catalog seed | `/api/health` → `"database":"ok"`; `/admin` shows Postgres | Unavailable (fail closed). Never set it on Production before approval: the build would migrate that database |
| `DATABASE_POOL_MAX` | `5` (default) | unset | No | integer | Connections per function instance | Pooler limits | Pooler dashboard: connections in use | Default 5 |
| `OIDC_ISSUER` | Issuer URL of the staging identity provider | unset | Yes | `https://…` (discovery at `/.well-known/openid-configuration`) | Sign-in | `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `APP_ORIGIN` | "Sign in" reaches the provider and comes back signed in | Unavailable (fail closed); sign-in hidden |
| `OIDC_CLIENT_ID` | Client id of a client used only by staging | unset | Yes | string | Sign-in | Redirect URI `<APP_ORIGIN>/auth/callback` registered at the provider | As above | As above |
| `OIDC_CLIENT_SECRET` | That client's secret (Sensitive) | unset | Yes | string | Sign-in (client_secret_basic, PKCE, nonce) | — | As above | As above |
| `APP_ORIGIN` | The portal staging URL above | production origin | Yes in practice | `https://host`, no path | OIDC redirect URI, CSRF same-origin check, redirects | — | Login returns to the same host; API calls are not 403 `bad_origin` | Redirects to the wrong host; API refuses calls made from the alias |
| `GAME_GRANT_SECRET` | 32+ random characters, same value on `rworld-games` Preview (Sensitive) | unset | Yes | ≥ 32 chars | Signs play grants (5 min, one session, one game) | Same value on the games host | A metered game loads; its framework URL carries `?grant=` | Unavailable (fail closed). Different from the games host's: every grant 403, no game starts, nothing charged |
| `GAMES_HOST_URL` | The games-host staging URL above | production games host | Yes for frame games | `https://host` | Where frame games load from; default `TRUSTED_FRAME_ORIGINS`; used by the catalog seed | Seed must run with the same value | Game iframe `src` starts with it | Frames refused or pointing at production |
| `TRUSTED_FRAME_ORIGINS` | unset (defaults to `GAMES_HOST_URL`) | — | No | origins, comma separated | Allowed frame origins | — | — | — |
| `UPSTASH_REDIS_REST_URL` | Staging Redis REST URL | unset | Recommended | `https://…upstash.io` | Rate limits shared across instances | `UPSTASH_REDIS_REST_TOKEN` | `/admin` → "Rate limits: Shared (Upstash)" | Per-instance limits (each instance counts separately) |
| `UPSTASH_REDIS_REST_TOKEN` | Its token (Sensitive) | unset | With the URL | string | As above | — | As above | As above |
| `ADMIN_EMAILS` | The test admin's e-mail | as today | No | e-mails, comma separated | Admin area (verified e-mails only) | Provider must assert `email_verified` | `/admin` opens for that account | No admin UI; credits only via the script |
| `GAME_TIME_POLICY` | unset | unset | No | `slug:FREE,slug:DISABLED` | Per-title override of FREE / METERED / DISABLED | — | Game page | Default policy |
| `GAME_TIME_PURCHASES`, `GAME_TIME_PARTNER_CREDITS`, `GAME_TIME_PARTNERS`, `GAME_TIME_PARTNER_<ID>_SECRET`, `GAME_TIME_PARTNER_TOPUP_URL`, `GAME_TIME_PROMOTIONS`, `GAME_TIME_LOYALTY` | unset | unset | No | `1` / list / ≥32 chars / https URL | Commercial features, all off | Decisions in GAME_TIME.md | — | Off (correct for now) |
| `GAME_TIME_MOCK_PARTNER` | unset | unset | No | `1` | Test partner; refused in production and Preview builds | — | — | — |
| `RWORLD_ALLOW_PGLITE`, `RWORLD_DB` | leave as they are | showcase values | No | `1` / `memory` | Showcase in-memory catalog | Ignored when `DATABASE_URL` is set | — | — |
| `TRUST_PROXY` | unset | unset | No | `0` | Client IP for rate limits behind other proxies | — | — | Vercel needs it unset |

The OIDC variables are the only sign-in variables in the code (`src/server/auth/oidc.ts`); there is no
session secret (session tokens are random and stored hashed).

## rworld-games

| Variable | Staging (Preview, branch feat/game-time) | Production today | Required | Format | What it does | How to check | If missing or wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GAME_GRANT_SECRET` | Same value as the portal's (Sensitive) | unset | Yes when the portal meters | ≥ 32 chars | Verifies grants on engine files | Framework file with a forged `?grant=` → 403 | Unset with `GAME_GRANT_REQUIRED` unset: every build public (today). Too short with `GAME_GRANT_REQUIRED=1`: engine files 503 |
| `GAME_GRANT_REQUIRED` | `1` | unset | Yes when the portal meters | `1` | Refuses engine files without a grant | Framework file without `?grant=` → 403 | Builds playable straight from the games host, unmetered |

The games host cannot see the portal's settings: `GAME_TIME=on` on the portal without both rows above
on the games host leaves every Unity build playable without a session. The staging frame policy is in
`games-host/vercel.json` (generated with `STAGING_HOSTS`, see `write-vercel-json.mjs`), not in a
variable. `PORTAL_ORIGINS` and `STAGING_HOSTS` are read only when regenerating that file locally.

## Setting them by hand (the connector gets 403 on environment variables)

For each row: Vercel dashboard → team `emiliocatteddu-6382's projects` → project → Settings →
Environment Variables → Add. Key as written; value as described; tick **Preview** only, untick
Production and Development; in "Git branch" choose `feat/game-time`; mark secrets **Sensitive**. Then
Deployments → the latest `feat/game-time` deployment → Redeploy (variables apply to new builds only).

Before the first staging deployment of the portal, once (from a machine that can reach the database):

```
DATABASE_URL=<staging pooled URL> GAMES_HOST_URL=<games staging URL> npm run db:migrate
DATABASE_URL=<staging pooled URL> GAMES_HOST_URL=<games staging URL> npm run db:seed
```

A test balance: `DATABASE_URL=<staging> npx tsx scripts/game-time-adjust.ts --user <test e-mail> --seconds 600 --reason "staging test" --key staging-1`
(the account must have signed in once). Deployment Protection: both projects protect previews with
Vercel Authentication. The games-host iframe needs the Vercel login cookie on its own domain inside
another site; if games do not load in the staging portal, open the games-host staging URL once in the
same browser, or switch `rworld-games` previews to unprotected (its files are public in production).
