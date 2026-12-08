# Game time

One balance of game time per portal account, in whole seconds, spent only while a game runs inside
the portal. It is not money: it cannot be withdrawn, transferred or exchanged. Code:
`src/server/game-time/`. Off unless `GAME_TIME=on`.

## Switches (all off by default)

| Variable | Effect |
|---|---|
| `GAME_TIME=on` | Games launched inside the portal (frame and embed) need a signed-in user with time |
| `GAME_TIME=opt-in` | Development and tests only: metered when the request has `rworld_game_time=1`; in production it counts as invalid (below) |
| `GAME_GRANT_SECRET` | ≥32 chars, same value on portal and games host: signs and checks play grants |
| `GAME_GRANT_REQUIRED=1` | Games host: refuse engine files without a grant (set once the portal meters every game) |
| `GAME_TIME_PARTNER_CREDITS=1` + `GAME_TIME_PARTNERS=<id,…>` + `GAME_TIME_PARTNER_<ID>_SECRET` | Accept signed partner events at `/api/game-time/partners/<id>/events` |
| `GAME_TIME_PARTNER_TOPUP_URL` | "Partner Top-Up" button in the no-time dialog (needs the partner flag; https only) |
| `GAME_TIME_MOCK_PARTNER=1` | Partner `mock` for development and tests; ignored in production |
| `GAME_TIME_PURCHASES=1` | Lets admins create `game_time` recharge packages (no provider or prices exist yet); the no-time dialog then offers "Buy Game Time" instead of "Add game time" |
| `GAME_TIME_PROMOTIONS=1` | Lets the ledger accept promotional credits (none are issued yet) |
| `GAME_TIME_LOYALTY=1` | Lets the ledger accept loyalty rewards (none exist: no wheel, thresholds or probabilities) |
| `GAME_TIME_POLICY` | Per-title overrides `slug:FREE,slug:DISABLED` of the content policy (below) |

Requirements to switch on in production: a real PostgreSQL (`DATABASE_URL`, migrations 0001 and 0002
applied), sign-in (`OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`) and `GAME_GRANT_SECRET` (32+
characters). Every variable, per Vercel project: [GAME_TIME_CONFIG.md](GAME_TIME_CONFIG.md).

Game time fails closed. `GAME_TIME` unset, empty, `off`, `false` or `0`: off, today's behaviour.
`on` with everything above: metered. Anything else (a typo, `opt-in` in production, a missing
requirement): **unavailable**: METERED titles show "Game temporarily unavailable" instead of
loading, DISABLED titles stay closed, the API answers 503 `unavailable`, the logs name what is
missing (`game_time_misconfigured`, names only). A database that cannot be reached is also 503
`unavailable`, never "no time" and never a free game. The catalog lives in the same database, so a
full database outage takes the whole portal down, as it does today.

## Data

- `game_time_accounts`: available, reserved (held by the open session), gross credits by source
  (purchased, partner, promotional, loyalty), consumed (time actually played), revoked, adjusted.
  `CHECK` keeps available and reserved ≥ 0.
- `game_time_ledger`: every movement, signed seconds, `balance_after`, source, external reference,
  unique idempotency key, session id, metadata. A trigger refuses UPDATE and DELETE (except detaching
  a deleted user). Corrections are new entries.
- `game_sessions`: pending → active ⇄ paused → completed | expired | insufficient_credits | terminated.
  A partial unique index allows one open session per user.
- `partner_credit_events`: one row per (partner, transaction, kind): idempotency and audit.
- User mapping for partners reuses `linked_accounts` with `product_slug = 'partner:<id>'`.

Invariant checked by `reconcile()`: available + reserved = sum of the ledger; reserved = held by the
open session; each per-source total = the sum of its entries.

## Session and charging

All times come from the database clock (`clock_timestamp()`), so several server instances agree.

1. `POST /api/game-time/sessions {game}`: signed in, balance > 0, no other open session → `pending`.
   Returns the frame URL with a play grant (5 minutes, one game, HMAC). Nothing is held or charged.
2. The game reports ready → `ready`: up to 15 s move from available to reserved (the lease: the next
   heartbeat plus 5 s of grace).
3. Every 10 s `heartbeat`: charges the whole seconds since the checkpoint (never past the lease end;
   the sub-second remainder carries over), then tops the lease back up to 15 s or to what is left.
   With 5 s left, the lease is 5 s.
4. `pause` charges whole seconds up to now, keeps the fraction of the current second for the resume
   (so pausing repeatedly never plays for free) and returns the rest of the lease; `resume` takes a
   new lease.
5. `end` (also sent with `keepalive` when the page goes away) charges up to now and settles:
   one `GAME_TIME_CONSUMPTION` entry with the seconds played, unused reserve back to available.

Abandoned sessions are closed by the next request of the same user, and by a sweep that any
game-time request starts after its response (at most once a minute per instance, 50 players per run;
`sweepStale()` can also run from a job):
pending after 5 minutes (uncharged), active at the end of the lease (charged up to the lease end, the
time the game was authorized to run; reported as out of time if the balance is zero), paused after
30 minutes (nothing held). Every operation runs in a transaction holding the account row lock.

## Client policy

- Charging starts when the game reports ready (Unity: the engine instance exists; Ring Shift: page
  loaded). Browsing, catalog, profile, loading and load errors are never charged.
- Hidden tab or minimized window: the game is paused for real (Unity's main loop stopped through
  `Module.pauseMainLoop`; Ring Shift's own pause, which it cannot leave until the portal resumes it)
  and the server stops charging. Coming back shows Resume; nothing resumes by itself.
- Nobody playing (since 2026-12-08): the game pauses itself, the same real pause, with the reason
  over it and Resume to go on:
  - no input in the game for `GAME_TIME_IDLE_SECONDS` (default 60 s; 10–600). The game frame
    reports that an input happened (tap, click, key, mouse or touch move), at most every 2 s, as
    `{type: "rworld:input"}` (games host `player.js`, Ring Shift `game.js`); never what it was.
    A frame that does not say it reports input (`input: true` in its `rworld:frame` message) is
    never idle-paused, so an old cached player cannot pause a game being played;
  - the window in the background for 3 s (`document.hasFocus()` false: another app or window in
    front while the tab stays visible; focus inside the game's frame counts as the page's).
  Before this, input was not looked at, and a game left open and visible was charged until the time
  ran out (reported 2026-12-08: a welcome credit of 10 minutes used up by about 2 minutes of play).
- No heartbeat answer by the end of the lease: the game is frozen and "Reconnecting…" shown; if
  the server has meanwhile closed the session, the game is removed and Play again offered.
- Out of time: the game is removed from the page (iframe unmounted, not covered) and the dialog
  shown. New time refreshes the balance; a new game starts only when the player starts it.
- The countdown is extrapolated with `performance.now()` from the last server answer; changing the
  device clock has no effect.

## Partners (foundation only)

Flow: signed request → partner enabled → HMAC-SHA256 over `t.body`, ±300 s → schema → idempotency
→ mapping → conversion → ledger. Events: `credit` and `reversal` (same `externalTransactionId`).
Unmapped events are kept and credited if resent after the account is linked; a reversal that arrives
first blocks the late credit; a reversal never takes the balance below zero (shortfall recorded).
No real partner API is implemented: authentication details, linking flow and currency policy must be
agreed with each partner first.

## Conversion

`convertToSeconds(amountMinor, currency)`: integers only (BigInt), 1 USD = 60 s, fractions of a
second dropped (never rounded up), max 6,000,000 s per event, anything but USD refused.

## Games host gating

`games-host/grant.mjs` checks the grant on engine files (`*.framework.js*`) only: without it a build
cannot start, while the large data and wasm files stay cacheable. Local server: active when
`GAME_GRANT_SECRET` is set. Vercel: `games-host/middleware.js` (Routing Middleware, verified to load on a
preview) does nothing until `GAME_GRANT_SECRET` or `GAME_GRANT_REQUIRED` is set on the games-host project.
`GAME_GRANT_REQUIRED=1` without a usable secret refuses engine files (503): it fails closed. The games
host cannot see the portal's settings: when the portal meters games, `GAME_GRANT_REQUIRED=1` must be set
here too, or the builds stay playable straight from the games host (check: an engine file without
`?grant=` answers 403).

## Residual limits (not solved by this design)

- Games run in the player's browser. Once a build is loaded (or its public files saved), a modified
  client can keep it running without heartbeats; the server then simply stops charging and the
  session closes. The server controls access and accounting, not code already running on a device.
- Data and wasm files remain public; only the engine file is gated, and only once enabled on Vercel.
- An abrupt close without the `keepalive` request is charged up to the end of the current lease (≤ 15 s).
- SCRAPLINE (external site) and Rfun Studio (own credits) are not metered: metering SCRAPLINE needs
  its own server to validate portal sessions.
- Rate limits are per instance unless Upstash is configured (existing limitation).

## Content policy

`contentPolicy(product)` in `src/server/game-time/config.ts` is the only place that decides which
titles game time applies to: FREE (launches as today), METERED (needs a signed-in player with time)
or DISABLED (not launchable while game time is on). Default: games that run inside the portal are
METERED, everything else FREE; SCRAPLINE and Rfun Studio are listed FREE with the reason. METERED on
a title that cannot be metered (an external site) becomes DISABLED, never silently free.

## Accounting bounds

Definitions, invariants and measurements: [GAME_TIME_ACCOUNTING.md](GAME_TIME_ACCOUNTING.md).

| Quantity | Bound | Where it comes from |
|---|---|---|
| Charged but not played | ≤ 15 s per session that ends without its "end" request (crash, power cut, network down at close) | The lease is charged when nothing says the game stopped |
| Charged while nobody plays, page open | ≤ the idle time (60 s) each time a game is left alone; ≤ 3 s with the window in the background | The automatic pause; until it, the game is running |
| Played but not charged | < 1 s per account | The last fraction of a second moves to the account and is charged with its next session (pauses carry it within a session) |
| Authorized but not charged | 0 | An unused lease returns to the balance when the session settles |
| Request latency | tens of ms per start/end | Times are taken when the server processes the request |

A modified client that keeps a loaded game running without heartbeats is not bounded by this: that is
the limit of client-side games, not of the accounting.

## Production database

Use the provider's pooled connection string; `DATABASE_POOL_MAX` per instance (default 5).
Game-time transactions set `lock_timeout` 3 s and `statement_timeout` 8 s, retry once on deadlock
or serialization failure and answer 503 "busy" otherwise (the browser retries). Migrations are
additive (0001 tables, 0002 one column with a default). `scripts/game-time-adjust.ts` makes
compensating admin entries; `reconcile()` checks a user's books.

Related: [GAME_TIME_ASSETS.md](GAME_TIME_ASSETS.md) (file access), [GAME_TIME_SCRAPLINE.md](GAME_TIME_SCRAPLINE.md),
[GAME_TIME_PARTNERS.md](GAME_TIME_PARTNERS.md).
