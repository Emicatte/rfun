# Game time: the accounting model

How a session's seconds move, what each quantity means, what the tests prove, and the limits that
follow from the lease. All times are on the database clock. Code: `src/server/game-time/sessions.ts`.

## Quantities

| Quantity | Meaning | Where it lives |
| --- | --- | --- |
| Authorized | How long the game may run without another accepted signal: from the checkpoint to `lease_until` (at most 15 s, less when the balance is smaller) | `game_sessions.lease_until` |
| Reserved | Seconds taken from the balance for an open session: what it has charged so far plus what its lease still holds | `game_sessions.held_seconds`, sum in `game_time_accounts.reserved_seconds` |
| Confirmed | Whole seconds charged to a session so far, from ready/resume to the last accepted heartbeat, pause or end | `game_sessions.consumed_seconds` |
| Played (observed) | Time from ready/resume to the last signal the server accepted while the lease was valid. Play after that signal cannot be observed | Not stored; the tests compute it |
| Booked | The session's single `GAME_TIME_CONSUMPTION` ledger row, written when it closes; equal to Confirmed at that moment | `game_time_ledger` |
| Released | Reserved seconds not charged, returned to the balance at a pause or at the close | `available_seconds` |
| Estimated at an abnormal close | A session that went silent (no end, no heartbeat) is charged up to its `lease_until`: the latest moment an unmodified player can still be running, since the player stops the game when its lease runs out | Charged by `settleStale` |
| Carry | The fraction of a second played before a pause, kept for the resume so pausing never gives free time | `game_sessions.carry_ms` |

Balance identity, per user: `available + reserved = sum(ledger)`; `reserved = sum(held) of open sessions`.

## Invariants (generative test, `tests/unit/game-time-invariants.test.ts`)

I1–I6 and I8 are unchanged from V2. I7 was too loose in V2: it compared a session's charge with the
time until the abandoned session was *noticed*, which can be long after its lease ended. It is now
four checks, per session:

| Check | Statement |
| --- | --- |
| I7a | charged ≤ authorized: never beyond what the server allowed |
| I7b | charged ≤ observed, for sessions closed normally (end, pause, replace, out of time) and for open sessions |
| I7c | charged > observed − 1 s: at most one second free per session |
| I7d | charged − observed ≤ lease, for sessions closed abnormally |

Result with 10,000 seeded operations: 444 sessions, 0 violations; 92 abnormal closes, overcharge
max 15.000 s, mean 13.85 s; undercharge max 0.990 s, mean 0.091 s. The test fails when the pause
carry is removed (I7c) and when a signal is accepted 3 s after the lease ended (I7b, lease check).

## Overcharge per user

Only an abrupt end (crash, power loss, network lost at exit, browser killed) is overcharged. Closing
the tab, reloading or navigating sends `end` with `keepalive`; hiding the tab pauses the game.

Measured (`tests/unit/game-time-scenarios.test.ts`, "repeated interruptions"):

| Interrupted sessions | Worst case (cut right after a heartbeat) | Cut at a random moment between heartbeats |
| ---: | ---: | ---: |
| 10 | 150 s | 98 s |
| 50 | 750 s | 513 s |
| 100 | 1,500 s | 1,003 s |

Per abrupt end: at most one lease (15 s), on average lease − heartbeat/2 = 10 s.

Final fractions (sessions ended normally): under 1 s each, in the player's favour; 100 sessions of
3.0–3.9 s left 48 s uncharged. There is no cross-session carry, so a modified client that opens and
ends sessions every 0.99 s would play for free; it is the same class of attack as a modified client
that ignores the lease altogether (see "Residual" in GAME_TIME_ASSETS.md), bounded only by
the start rate limit (30 a minute per user).

## Ways to reduce the overcharge (not applied)

| Option | Effect on the bound per abrupt end | Cost | Verdict |
| --- | --- | --- | --- |
| Keep heartbeat 10 s, lease 15 s (today) | max 15 s, mean 10 s | — | Current |
| Heartbeat 10 s, lease 12 s | max 12 s, mean 7 s | Only 2 s for a late heartbeat: more sessions closed on slow mobile networks | Possible; measure false expiries in staging first |
| Heartbeat 5 s, lease 8 s | max 8 s, mean 5.5 s | Twice the heartbeat requests and writes (800 players = 160 a second, the level where one 2-CPU instance degraded in the V2 load test) | Only if the product needs it |
| Charge an abandoned session only to its last heartbeat | 0 s | A modified client stops heartbeating and plays the whole lease free, session after session: unlimited free time | Rejected |
| Charge half the lease on an abandoned session | max 7.5 s | 7.5 s free per session for a modified client, same unlimited pattern | Rejected |
| Carry the final fraction to the user's next session | Free time from fractions ≤ 1 s per user instead of per session | One column on the account and a migration | Not needed for honest clients |

The figures for the alternative leases are computed from the same model (max = lease, mean = lease −
heartbeat/2 for a uniform cut), which the measurement for the current lease confirms (10.03 s mean
measured for 100 sessions).
