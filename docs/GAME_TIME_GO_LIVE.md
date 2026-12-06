# Game time on rfun.io: go-live runbook

Decided by the owner on 2026-12-06: game time goes live on rfun.io, with a temporary welcome
credit of 10 minutes for each account with a verified e-mail. The merge to `main` happens only
after the owner's explicit "go". Purchases, partner credits, promotions and loyalty stay off.

## What changes for players

- Browsing stays open. Every METERED title (all frame and embed games) needs a signed-in account
  with game time. SCRAPLINE and Rfun Studio stay FREE (`CONTENT_POLICY`).
- A new account gets 10 minutes once, after confirming its e-mail address (Auth0 sends the message
  at sign-up; the credit is given at the next sign-in, or with "Refresh my balance" on `/game-time`).
- Without game time a game shows "No game time remaining"; buying is not possible yet.

## Production resources (separate from staging)

| Resource | Name | Notes |
| --- | --- | --- |
| Neon | `rfun-production` (Frankfurt, Free) | Created from Vercel → Storage, **not connected** to a Vercel project. Same migrations, runtime role `rfun_app` and catalog as staging, with launch URLs on `https://rworld-games.vercel.app` |
| Auth0 | new tenant (EU, Production) | Regular Web Application, Client Secret (Basic), callback `https://www.rfun.io/auth/callback`, logout `https://www.rfun.io/`, database connection only |
| Upstash | `rfun-production` (Free, eu-central-1) | Rate limits only |
| Secrets | new `GAME_GRANT_SECRET` | Never the staging one |

## Variables (Vercel, environment **Production**)

rworld-portal: `DATABASE_URL` (pooled, `rfun_app`, `sslmode=verify-full`, Secret), `OIDC_ISSUER`,
`OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (Secret), `UPSTASH_REDIS_REST_URL`,
`UPSTASH_REDIS_REST_TOKEN` (Secret), `GAME_GRANT_SECRET` (Secret), `GAME_TIME=on`,
`GAME_TIME_WELCOME_SECONDS=600`. `APP_ORIGIN` (`https://www.rfun.io`) and `GAMES_HOST_URL`
(`https://rworld-games.vercel.app`) are already set. `RWORLD_ALLOW_PGLITE` / `RWORLD_DB` are
ignored once `DATABASE_URL` is set.

rworld-games: `GAME_GRANT_SECRET` (same value, Secret), `GAME_GRANT_REQUIRED=1`.

Setting these changes nothing until a production deploy of the `feat/game-time` code: today's
`main` has no game time code and no games-host middleware.

## Order

1. Resources created; database migrated, role and catalog in place; `rfun_app` password set by the owner.
2. Variables set on Production (both projects). Do not press Vercel's "Redeploy".
3. Owner's "go".
4. Fast-forward `main` to `feat/game-time` (main has no commits of its own). Both projects deploy
   from the same push. For a minute or two the portal may report game time "temporarily
   unavailable" while the games host is still deploying: the preflight fails closed, never free.
5. Checks (below), then a real sign-up on rfun.io.

## Checks after the deploy

- `https://www.rfun.io/api/health` → `"database":"ok"` and Neon shows `rfun_app` connections.
- `https://www.rfun.io/api/game-time` signed out → 401 (503 means the preflight failed: see logs).
- `https://rworld-games.vercel.app/grant-preflight/Build/preflight.framework.js` → 403 "missing".
- Sign-in reaches the production Auth0 tenant and returns to `https://www.rfun.io/auth/callback`.
- New account → confirm e-mail → `/game-time` shows 10 min → a game counts down; `/profile`
  shows the promotional credit and the consumption.
- `scripts/game-time-report.ts` (read-only) against production: no attention items.

## Rollback

- Fastest: Vercel **Instant Rollback** of both projects to the deployments that were live before
  the merge (portal `dpl_FDXex11WGDbXAZV7jCPxKLrHfhfH`, games `dpl_BWVmGubpJUEcf7VrhEwSLgiL1d1K`,
  both `main` @ `e39fde2`). Games become free again as today; the database keeps its data.
- Without rolling back code: remove `GAME_TIME` (portal) and `GAME_GRANT_REQUIRED` (games), then
  redeploy production.

## Ending the welcome credit

Remove `GAME_TIME_WELCOME_SECONDS` from the portal's Production variables and redeploy. Credits
already given stay in the ledger (type `PROMOTIONAL_CREDIT`, source `welcome`).

## Known limits

- One welcome credit per account with a verified e-mail: someone with many mailboxes can collect
  it many times (10 minutes each, no cash value). Watch `game_time_welcome` in the logs.
- Auth0's built-in e-mail service is meant for testing and is rate limited; before a wider launch
  configure an e-mail provider in Auth0.
- Free plans: Neon 100 CU-hours/month, Upstash 500k commands/month (about 18 commands per minute
  of play), Auth0 Free after the trial.
- Not yet run: the 20-step cloud validation and the 14 device tests (docs/GAME_TIME_MANUAL_TESTS.md).
