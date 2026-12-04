# Game time

One balance of game time per portal account, in whole seconds, spent only while a game runs inside
the portal. It is not money: it cannot be withdrawn, transferred or exchanged. Code:
`src/server/game-time/`. Off unless `GAME_TIME=on`.

## Switches (all off by default)

| Variable | Effect |
|---|---|
| `GAME_TIME=on` | Games launched inside the portal (frame and embed) need a signed-in user with time |
| `GAME_TIME=opt-in` | Development and tests only (refused in production): metered when the request has `rworld_game_time=1` |
| `GAME_GRANT_SECRET` | ≥32 chars, same value on portal and games host: signs and checks play grants |
| `GAME_GRANT_REQUIRED=1` | Games host: refuse engine files without a grant (set once the portal meters every game) |
| `GAME_TIME_PARTNER_CREDITS=1` + `GAME_TIME_PARTNERS=<id,…>` + `GAME_TIME_PARTNER_<ID>_SECRET` | Accept signed partner events at `/api/game-time/partners/<id>/events` |
| `GAME_TIME_PARTNER_TOPUP_URL` | "Partner Top-Up" button in the no-time dialog (needs the partner flag; https only) |
| `GAME_TIME_MOCK_PARTNER=1` | Partner `mock` for development and tests; ignored in production |
| `GAME_TIME_PURCHASES=1` | Lets admins create `game_time` recharge packages (no provider or prices exist yet) |
| `GAME_TIME_PROMOTIONS=1` | Lets the ledger accept promotional and loyalty credits (none are issued yet) |

Requirements to switch on in production: a real PostgreSQL (`DATABASE_URL`, migrations 0001 applied)
and sign-in (OIDC). The showcase deployment (in-memory database, no sign-in) cannot meter anything.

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
2. The game reports ready → `ready`: up to 30 s move from available to reserved (the lease).
3. Every 10 s `heartbeat`: charges the whole seconds since the checkpoint (never past the lease end;
   the sub-second remainder carries over), then tops the lease back up to 30 s or to what is left.
   With 5 s left, the lease is 5 s.
4. `pause` charges up to now and returns the rest of the lease; `resume` takes a new lease.
5. `end` (also sent with `keepalive` when the page goes away) charges up to now and settles:
   one `GAME_TIME_CONSUMPTION` entry with the seconds played, unused reserve back to available.

Abandoned sessions are closed by the next request of the same user (or `sweepStale()` from a job):
pending after 5 minutes (uncharged), active at the end of the lease (charged up to the lease end, the
time the game was authorized to run; reported as out of time if the balance is zero), paused after
30 minutes (nothing held). Every operation runs in a transaction holding the account row lock.

## Client policy

- Charging starts when the game reports ready (Unity: the engine instance exists; Ring Shift: page
  loaded). Browsing, catalog, profile, loading and load errors are never charged.
- Hidden tab or minimized window: the game is paused for real (Unity's main loop stopped through
  `Module.pauseMainLoop`; Ring Shift's own pause, which it cannot leave until the portal resumes it)
  and the server stops charging. Coming back shows Resume; nothing resumes by itself.
- No input is not inactivity: nothing is inferred from input.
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
`GAME_GRANT_SECRET` is set. Vercel: `games-host/edge/grant-proxy.mjs` exists but is **not active** and
has not run on Vercel; enable it on a preview deployment first (see games-host/README.md).

## Residual limits (not solved by this design)

- Games run in the player's browser. Once a build is loaded (or its public files saved), a modified
  client can keep it running without heartbeats; the server then simply stops charging and the
  session closes. The server controls access and accounting, not code already running on a device.
- Data and wasm files remain public; only the engine file is gated, and only once enabled on Vercel.
- An abrupt close without the `keepalive` request is charged up to the end of the current lease (≤ 30 s).
- SCRAPLINE (external site) and Rfun Studio (own credits) are not metered: metering SCRAPLINE needs
  its own server to validate portal sessions.
- Rate limits are per instance unless Upstash is configured (existing limitation).
