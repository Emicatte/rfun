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
| Carry (session) | The fraction of a second played before a pause, kept for the resume so pausing never gives free time | `game_sessions.carry_ms` |
| Carry (account) | The fraction of a second played when the last session closed (0–999 ms), moved into the account's next session at "ready" so it is charged there (V4) | `game_time_accounts.carry_ms` |

Balance identity, per user: `available + reserved = sum(ledger)`; `reserved = sum(held) of open sessions`.

## Invariants (generative test, `tests/unit/game-time-invariants.test.ts`)

I1–I6 and I8 are unchanged from V2. I7 was too loose in V2: it compared a session's charge with the
time until the abandoned session was *noticed*, which can be long after its lease ended. Since V4 a
session also starts with the fraction its account carried in ("carry in", < 1 s), so the per-session
checks include it, and one exact per-account check was added:

| Check | Statement |
| --- | --- |
| I7a | charged ≤ authorized + carry in: never beyond what the server allowed |
| I7b | charged ≤ observed + carry in, for sessions closed normally (end, pause, replace, out of time) and for open sessions |
| I7c | charged > observed + carry in − 1 s: less than one second left uncharged by a session |
| I7d | charged − observed − carry in ≤ lease, for sessions closed abnormally |
| I7e | per account, whenever no session is open: Σ charged + account carry = Σ authorized, to the millisecond, with 0 ≤ carry < 1 s |

I7e means nothing played is lost or invented between sessions, and at most 999 ms per account is
ever uncharged, however many sessions it opens.

Result with 10,000 seeded operations (V4): 444 sessions, 0 violations; 92 abnormal closes, overcharge
max 15.000 s, mean 13.84 s; per-session undercharge max 0.990 s, mean 0.105 s (carried, not lost);
account carry left at the end max 0.499 s. The test fails when the pause carry is removed (I7c), when
a signal is accepted after the lease ended (I7b), when the account carry is not moved into the next
session (I7e, I7c) and when it is not stored at the close (I7e).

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

Final fractions (sessions ended normally): since V4 the fraction left when a session closes is stored
on the account and charged with the account's next session (`carry_ms`, moved under the account row
lock at "ready"). Before V4, 100 sessions of 3.0–3.9 s left 48.2 s uncharged and a modified client
opening and ending sessions every 0.99 s played for free; now both leave less than 1 s per account
in total (`tests/unit/game-time-scenarios.test.ts`, "fractions of a second carried"). Example: 750 ms,
750 ms and 500 ms in three sessions are charged 0 s, 1 s and 1 s: 2 s in total. The carry is time
played, not credit: reversals do not touch it, and an account that never plays again keeps < 1 s
uncharged.

## Ways to reduce the overcharge (not applied)

| Option | Effect on the bound per abrupt end | Cost | Verdict |
| --- | --- | --- | --- |
| Keep heartbeat 10 s, lease 15 s (today) | max 15 s, mean 10 s | — | Current |
| Heartbeat 10 s, lease 12 s | max 12 s, mean 7 s | Only 2 s for a late heartbeat: more sessions closed on slow mobile networks | Possible; measure false expiries in staging first |
| Heartbeat 5 s, lease 8 s | max 8 s, mean 5.5 s | Twice the heartbeat requests and writes (800 players = 160 a second, the level where one 2-CPU instance degraded in the V2 load test) | Only if the product needs it |
| Charge an abandoned session only to its last heartbeat | 0 s | A modified client stops heartbeating and plays the whole lease free, session after session: unlimited free time | Rejected |
| Charge half the lease on an abandoned session | max 7.5 s | 7.5 s free per session for a modified client, same unlimited pattern | Rejected |
| Carry the final fraction to the user's next session | Free time from fractions ≤ 1 s per user instead of per session | One column on the account and a migration | **Applied in V4** (migration 0003) |

The figures for the alternative leases are computed from the same model (max = lease, mean = lease −
heartbeat/2 for a uniform cut), which the measurement for the current lease confirms (10.03 s mean
measured for 100 sessions).
