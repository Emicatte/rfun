# Game time: configuration manifest and staging setup

Every environment variable game time reads, taken from the code (`grep process.env`), where it goes,
and how to set up the staging services (Neon, Auth0, Upstash, Vercel). Values are never written here.
Staging means the Vercel **Preview** environment restricted to the Git branch `feat/game-time`;
production values stay as they are until the merge is approved. The owner's step-by-step version (in
Italian) is in the V4 report.

| Project | Id | Staging URL (branch alias, checked 2026-12-05) |
| --- | --- | --- |
| `rworld-portal` | `prj_F7GAb3h085uAC5lBtldLfZh6Et1T` | `https://rworld-portal-git-feat-game-time-emiliocatteddu-6382s-projects.vercel.app` |
| `rworld-games` | `prj_1zORSoo8m4S8UBdcfHCYjVmoIgi2` | `https://rworld-games-git-feat-game-time-emiliocatteddu-6382s-projects.vercel.app` |

Vercel sets `NODE_ENV=production` for Preview builds too, so staging runs the production rules
(fail-closed checks, games-host preflight, `__Host-` session cookie, https-only OIDC). Always use the
branch alias above, never a per-deployment URL: sign-in, CSRF and the games-host frame policy are
bound to it.

## Environments

| | Local development | Staging | Production |
| --- | --- | --- | --- |
| Database | PGlite in `var/` (or Postgres via `DATABASE_URL`) | Neon project `rfun-game-time-staging` (`frosty-river-30464984`, Frankfurt, Free, PostgreSQL 18), created from Vercel → Storage (the Neon organization is managed by Vercel). Migrations 0000–0003, role `rfun_app` and catalog applied on 2026-12-05 | none today (showcase, in-memory catalog) |
| Sign-in | `npm run dev:idp` (development-only provider) | Auth0 tenant `rfun-staging` (EU, Development), one Regular Web Application, Client Secret (Basic), database connection only (Google off) | none today |
| Rate limits | in-process | Upstash Redis `rfun-game-time-staging` (Free, AWS eu-central-1) | in-process |
| Games host previews | — | Vercel Authentication off on `rworld-games` (frames must load on Safari and iPhone); engine files still need a grant | unchanged |
| Secrets | dev values in `playwright.config.ts` / `.env.local` | generated for staging only | generated separately before go-live, never the staging ones |
| Game time | `opt-in` cookie or `on` | `on` (Preview, branch `feat/game-time`) | unset (off) |

## rworld-portal

| Variable | Staging value (Preview, branch `feat/game-time`) | Production today | Required with `GAME_TIME=on` | Format | What it does | How to check | If missing or wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GAME_TIME` | `on` | unset | — | `on`; off = unset, `off`, `false`, `0` | Switches metering on | `GET /api/game-time` signed out: 401 (on), 404 (off), 503 (unavailable) | Unset: games free as today. Any other value: METERED titles "temporarily unavailable" |
| `DATABASE_URL` | Neon **pooled** connection string for role `rfun_app` (Sensitive) | unset | Yes | `postgresql://rfun_app:…@ep-…-pooler.<region>.aws.neon.tech/neondb?sslmode=verify-full` | Accounts, ledger, sessions, catalog, users | `/api/health` → `"database":"ok"` | Unavailable (fail closed). Builds never migrate (see "Migrations") |
| `DATABASE_POOL_MAX` | not needed (default 5) | unset | No | integer | Connections per function instance | — | Default 5 |
| `OIDC_ISSUER` | `https://<tenant>.<region>.auth0.com/` | unset | Yes | https URL | Sign-in (discovery) | "Sign in" reaches Auth0 and comes back signed in | Unavailable (fail closed) |
| `OIDC_CLIENT_ID` | Client ID of the staging Auth0 application | unset | Yes | string | Sign-in | As above | As above |
| `OIDC_CLIENT_SECRET` | Its Client Secret (Sensitive) | unset | Yes | string | Sign-in (`client_secret_basic`, PKCE, nonce, signed ID token) | As above | As above |
| `APP_ORIGIN` | The portal staging URL above | production origin | Yes in practice | `https://host`, no path | OIDC redirect and logout URIs, CSRF origin check, redirects | Sign-in returns to the alias; API calls are not 403 `bad_origin` | Wrong host for redirects; POSTs refused |
| `GAME_GRANT_SECRET` | 64 hex characters, **same value** on `rworld-games` Preview (Sensitive) | unset | Yes | ≥ 32 chars | Signs play grants (5 min, one session, one game) | A metered game loads; its engine URL carries `?grant=` | Unavailable (fail closed); preflight `secret_mismatch` if it differs from the games host |
| `GAMES_HOST_URL` | The games-host staging URL above | production games host | Yes for frame games | `https://host` | Where frame games load from; preflight target; catalog seed | Game iframe `src` starts with it | Frames refused, or preflight fails |
| `GAMES_HOST_BYPASS` | **Staging only**: the `rworld-games` "Protection Bypass for Automation" secret (Sensitive) | never | Only while `rworld-games` previews are protected | string | Lets the portal's server-side preflight reach the protected preview games host | Logs show no `game_time_misconfigured` with `deployment_protection` | Preflight fails with `deployment_protection`: METERED titles unavailable |
| `UPSTASH_REDIS_REST_URL` | REST URL of the staging Upstash database | unset | Recommended | `https://…upstash.io` | Rate limits shared across instances | Two requests to two instances share one counter | Per-instance limits |
| `UPSTASH_REDIS_REST_TOKEN` | Its standard (read-write) token (Sensitive) | unset | With the URL | string | As above | — | As above |
| `ADMIN_EMAILS` | not needed | as today | No | e-mails | Admin area (verified e-mails only) | — | No admin UI (credits are given with the script) |
| `GAME_TIME_WELCOME_SECONDS` | `600` only to test the welcome credit | `600` during the rfun.io test period (docs/GAME_TIME_GO_LIVE.md), then removed | No | whole seconds 1–3600; anything else is off | One-time free game time per account with a verified e-mail, as `PROMOTIONAL_CREDIT` source `welcome` (other promotions stay off) | `/game-time` shows the offer until received; logs `game_time_welcome` | Off: no welcome credit |
| `GAME_TIME_IDLE_SECONDS` | unset (60 s); e2e tests use `12` | unset (60 s) | No | whole seconds 10–600; anything else is 60 | A game with no input for this long pauses itself (docs/GAME_TIME.md, Client policy) | The pause shows "Nobody was playing" | 60 s |
| `GAME_TIME_LEASE_SECONDS` | unset; `12` only during the lease comparison | never (ignored in production) | No | `12` | Lease comparison 12 s vs 15 s | Logs `game_time_heartbeat_late` show `leaseSeconds` | 15 s |
| `GAME_TIME_POLICY` | unset | unset | No | `slug:FREE,slug:DISABLED` | Per-title override | Game page | Default policy |
| `GAME_TIME_PURCHASES`, `GAME_TIME_PARTNER_CREDITS`, `GAME_TIME_PARTNERS`, `GAME_TIME_PARTNER_<ID>_SECRET`, `GAME_TIME_PARTNER_TOPUP_URL`, `GAME_TIME_PROMOTIONS`, `GAME_TIME_LOYALTY`, `GAME_TIME_MOCK_PARTNER` | unset | unset | No | — | Commercial features and test partner, all off | — | Off (correct for now) |
| `RWORLD_ALLOW_PGLITE`, `RWORLD_DB` | leave as they are | showcase values | No | — | Showcase in-memory catalog; ignored when `DATABASE_URL` is set | — | — |

Setting them in the Vercel dashboard (seen on 2026-12-05): a variable of type **Secret** is offered
for **Production** by default. Open **Environments**, untick Production, tick Preview, then use
**Select a Custom Preview Branch** → `feat/game-time`, and check the list shows "Preview" after
saving. A staging secret saved on Production is not used until a production deploy, but must be
moved before one. After adding a variable Vercel offers **Redeploy**: dismiss it (it can redeploy
production); staging redeploys come from a push to `feat/game-time`.

Not Vercel variables (used only from a person's computer): `MIGRATION_DATABASE_URL` (Neon **direct**
string for `neondb_owner`, for `npm run db:migrate`), and `DATABASE_URL` for the scripts
`db:seed`, `game-time-adjust.ts`, `game-time-report.ts`. Keep them in a local, git-ignored file
(`.env.staging.local`) and load them only in the shell that runs the script.

The OIDC variables are the only sign-in variables in the code (`src/server/auth/oidc.ts`). There is
no session secret: the session cookie holds a random 256-bit token and only its SHA-256 is stored, so
nothing is signed and there is nothing to keep secret or rotate.

## rworld-games

| Variable | Staging value (Preview, branch `feat/game-time`) | Production today | Required | Format | What it does | How to check | If missing or wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GAME_GRANT_SECRET` | Same value as the portal's (Sensitive) | unset | Yes when the portal meters | ≥ 32 chars | Verifies grants on engine files | Forged `?grant=` → 403 | Preflight fails (`secret_mismatch` / `unprotected`): METERED titles unavailable on the portal |
| `GAME_GRANT_REQUIRED` | `1` | unset | Yes when the portal meters | `1` | Refuses engine files without a grant | No `?grant=` → 403 | Preflight fails (`unprotected`): METERED titles unavailable |

Since V4 the portal checks this itself (`src/server/game-time/preflight.ts`): in production it asks
the games host for a probe engine file without a grant (must be 403) and with a grant it signed
(must reach the file: 404). Until both hold, game time is "unavailable", so switching `GAME_TIME=on`
before the games host is protected cannot make games free. `scripts/game-time-grant-check.ts` runs the
same kind of check by hand.

## Migrations and seed (never run by a deploy)

`vercel.json` builds with `npm run db:snapshot && npm run build`: no deployment touches a database.

```
# status only (what is applied, what is pending, any destructive statement)
MIGRATION_DATABASE_URL=<direct owner URL> npm run db:migrate
# apply, naming the host you mean to change
MIGRATION_DATABASE_URL=<direct owner URL> npm run db:migrate -- --apply --confirm-host <ep-….aws.neon.tech>
# catalog rows (categories, products) that are missing; never users, balances or the ledger
DATABASE_URL=<pooled rfun_app URL> GAMES_HOST_URL=<games staging URL> npm run db:seed -- --apply --confirm-host <ep-…-pooler.…>
```

The migration script refuses `DATABASE_URL`, pooled hosts, Vercel builds, a mismatched
`--confirm-host`, applied files edited later, and destructive statements (unless
`--allow-destructive`). All migrations so far are additive (a unit test checks it).

## Database roles

The other Neon project in the same organization (`neon-apricot-xylophone`) belongs to another
application: never use it for game time.

Staging was set up through the Neon connector: `rfun_app` was created `NOLOGIN` without a password
(same grants and settings as the file below); the owner enables it with
`ALTER ROLE rfun_app WITH LOGIN PASSWORD '<openssl rand -hex 24>';` in the Neon SQL Editor, so the
password never leaves their hands.

`scripts/sql/runtime-role.sql`, run once by `neondb_owner` after the first migration: creates
`rfun_app` (rows only: no DDL, no UPDATE/DELETE on the ledger) with `statement_timeout` and
`idle_in_transaction_session_timeout` of 15 s as role settings. Neon's pooler (PgBouncer, transaction
mode) refuses those as connection parameters, so the portal no longer sends them (`poolConfig` in
`src/server/db/index.ts`); game-time transactions also set lock 3 s / statement 8 s / idle 15 s
locally. Verified through PgBouncer 1.22 in transaction mode with `rfun_app`
(`tests/unit/game-time-postgres.test.ts`, "staging-like run").

## Monitoring (logs and a read-only report)

JSON log lines (Vercel → project → Logs, search by `msg`):

| `msg` | Where | Meaning |
| --- | --- | --- |
| `game_time_misconfigured` | portal | Game time switched on but cannot run (missing variable, invalid `GAME_TIME`, games host `unprotected` / `secret_mismatch` / `deployment_protection` / `unreachable`) |
| `game_time_database_unavailable` | portal | A game-time request answered 503 because the database was unreachable |
| `database_idle_connection_lost` | portal | The database closed an idle pooled connection (restart, failover) |
| `game_time_swept` | portal | Abandoned sessions closed by the sweep (`users`) |
| `game_time_sweep_failed` | portal | The sweep itself failed |
| `game_time_heartbeat_late` | portal | A heartbeat accepted more than 1 s late (`gapMs`, `leaseSeconds`) |
| `game_time_heartbeat_expired` | portal | A heartbeat arrived after its lease: the session was closed as expired |
| `game_time_slow` | portal | A session action took more than 1 s (`action`, `ms`) |
| `auth_callback_failed` | portal | Sign-in came back but failed (`reason`, error class; never tokens) |
| `grant_rejected` | portal (Ring Shift), games host | A grant was refused (`game`, `reason`; never the grant) |
| `grant_misconfigured` | games host | `GAME_GRANT_REQUIRED=1` but the secret is `unset` or `short` (never its value); engine files answer 503 |
| `rate_limit_store_unavailable` | portal | Upstash failed; local limits for 30 s |

`DATABASE_URL=<…> npx tsx scripts/game-time-report.ts [--since …] [--until …]` (read-only): sessions
and seconds played, how sessions ended, what abnormal closes cost, open sessions left more than 10
minutes past their end, reserve not explained by open sessions, and the books of every account active
in the window. Exit code 1 when a person should look.

A scheduled sweep is not needed for staging: abandoned sessions are closed by the next game-time
request on any instance (at most once a minute per instance), and a returning player is settled on
their own first request. Add a periodic job when any of these is seen in the report:
`staleOpenSessions.n > 0` on two consecutive daily runs while there was game traffic; reserve held by
stale sessions above 0.1 % of the day's seconds played; or a partner settlement or report that needs
every session closed within a fixed time. Vercel Cron runs only on production deployments.

## Lease comparison (staging only)

Keep 15 s. To compare, set `GAME_TIME_LEASE_SECONDS=12` on the portal Preview (branch
`feat/game-time`), redeploy, run the same device tests (docs/GAME_TIME_MANUAL_TESTS.md, network
sections) and the report for that window; then remove it and redeploy. Compare: `endings`
(`heartbeat_timeout` share), `abnormalCloses.avg_ms` (overcharge per abrupt end), the count and `gapMs`
of `game_time_heartbeat_late`, `game_time_heartbeat_expired` counts, and `game_time_slow`. The
browser never certifies time played: both leases bound what an unmodified player can run unpaid.
