# Game time: manual tests on real devices

For what automation cannot cover: Safari on Mac and iPhone (automated WebKit is not Safari), Chrome
on Mac, Firefox, real touch, real audio, real sleep and network changes. Run on the **staging** portal
once it is configured (docs/GAME_TIME_CONFIG.md), with test accounts and test time only. Never on
production, never with a real account or a real payment.

Staging URL (always this one, not a per-deployment URL):
`https://rworld-portal-git-feat-game-time-emiliocatteddu-6382s-projects.vercel.app`

Devices, one sheet each: Mac + Safari, Mac + Chrome, iPhone + Safari, Firefox (Mac or another
computer). Write down, per device: device and OS version, browser and version, date, and PASS / FAIL
with a note for every FAIL. A test passes only if every "Expected" line holds. A test not run stays
empty: it is not a PASS.

Builds to use (they cover the different kinds of build): Tile Match (gzip), Arrow Escape (Brotli,
hashed names), Merge Room (has an analytics timer), Ball Sort (stops when unfocused), Rainbow Jump
(stored as Brotli), Puzzle Match (the largest, 48 MB) and Ring Shift (the portal's own embedded game).

Preparation:

1. Vercel login: the staging portal is protected by Vercel Authentication. Open the staging URL and
   sign in to Vercel with the account that owns the projects; on iPhone do it in Safari itself. The
   games load in a frame from the staging games host: Safari (and Firefox) do not send the Vercel
   login cookie to a frame on another site, so the games host's previews must be unprotected (owner
   step in the V4 report). If a game stays on its loading screen with "Authentication Required" in
   the frame, that step is missing.
2. Two test accounts: on the staging site press "Sign in", then "Sign up" on the Auth0 page, with two
   addresses you control (e.g. `you+rfun-a@…`, `you+rfun-b@…`). Use a private window or a second
   browser for the second account, or sign out first ("Sign out" now also ends the Auth0 session).
3. Test time: from your own computer, with the staging database variables in a local file that is
   never committed or pasted anywhere (docs/GAME_TIME_CONFIG.md, "Not Vercel variables"):
   `set -a; . ./.env.staging.local; set +a; npx tsx scripts/game-time-adjust.ts --user <account e-mail> --seconds 6000 --reason "staging test" --key staging-a-1`
   (6000 s = 100 minutes; the account must have signed in once; a repeated `--key` changes nothing).
4. Open /profile and note "Available".

## 1. Load and charge start

1. Open the game page. Watch the bar while the game loads.
2. When the game shows its first screen, note "Time left".

Expected: "Time left" does not move while the game is loading; it starts counting down only once the
game is on screen. PASS / FAIL.

## 2. Real pause on a hidden tab or app switch

1. Play for about 20 seconds, with sound on.
2. Switch to another tab (Mac) or to the home screen (iPhone, Android) for 30 seconds, then come back.

Expected: on return the game is behind a "Paused" overlay; sound stopped while away and is still
off; the game did not advance (a timer or a moving object in the game is where it was); "Time left"
is the same as when you left (± 1 s); tapping the game does nothing until "Resume". PASS / FAIL.

## 3. Resume

1. Press "Resume".

Expected: the game continues from the same state (same level, score, position); sound returns;
"Time left" counts down again. PASS / FAIL.

## 4. Full screen

1. Press "Full screen". On iPhone it fills the window (Safari has no full screen for pages).
2. Play 10 seconds; rotate the phone to landscape and back.
3. Press "Exit full screen".

Expected: the game fills the screen, keeps running and keeps its aspect ratio; "Time left" is shown
in the slim bar; the exit button is visible and works; after exiting, the page looks as before.
PASS / FAIL.

## 5. Short network loss

1. While playing, turn on airplane mode for 3 seconds, then turn it off.

Expected: the game keeps running; nothing changes on screen except possibly the sync dot turning
amber for a moment. PASS / FAIL.

## 6. Long network loss

1. While playing, turn on airplane mode for 30 seconds, then turn it off.

Expected: within about 15 seconds of losing the network the game freezes with "Reconnecting…"; when
the network is back the panel says the session was closed because the connection was lost for too
long, and offers "Play again". In /profile the session is charged at most 15 seconds more than you
played before the loss. PASS / FAIL.

## 7. Sleep

1. While playing, lock the phone or close the laptop lid for 2 minutes, then reopen.

Expected: as test 6 (session closed, at most 15 s charged beyond play), or, if the browser hid the
page first, as test 2 (paused, nothing charged). Never more than 15 s charged for the 2 minutes.
PASS / FAIL.

## 8. Another device

1. While playing on device A, open the same game on device B with the same account.
2. On B press "End it and play here".

Expected: B says you are already playing elsewhere; after "End it and play here", A shows that the
session was closed from another device and B starts. PASS / FAIL.

## 9. Running out of time

1. Bring the balance down to about 30 seconds (play, or adjust with a negative test entry), then
   play until it runs out, in full screen.

Expected: full screen closes by itself; the game disappears; "No game time remaining" appears with
"Add game time" and "Back to Games"; the rest of the site works; /profile shows Available 0.
PASS / FAIL.

## 10. New time

1. With the dialog open, add 60 seconds to the account (script of the preparation, new `--key`) and
   wait up to 15 seconds.

Expected: the dialog says you have game time again and offers "Play now"; nothing starts until you
press it. PASS / FAIL.

## 11. Totals

1. Compare "Time played" entries in /profile with what you played (a phone stopwatch is enough).

Expected: each normally ended session is within 1 second of the stopwatch (the leftover fraction is
charged with the next session, so the sum of normally ended sessions is within 1 second of the sum of
the stopwatch times); sessions ended by tests 6 and 7 are at most 15 seconds above. PASS / FAIL.

## 12. Two accounts are separate

1. Account A in one browser, account B in a private window (or another browser). Give only A time.
2. In B, open /profile and the game pages; try to resume A's game from B's window history.

Expected: B shows its own balance (0) and cannot play metered games; nothing of A (balance, sessions,
"Time played") appears in B; A's game keeps running and its balance is unchanged. PASS / FAIL.

## 13. Sign out on a shared device

1. In account A press "Sign out" (on /profile). Confirm on the Auth0 page if it asks.
2. Press "Sign in" again.

Expected: you land on the public home page signed out; the second "Sign in" asks for e-mail and
password again (it does not enter A silently). PASS / FAIL.

## 14. Zero balance, rest of the site

1. With an account at 0, browse home, games list, SCRAPLINE, Rfun Studio, /profile.

Expected: everything opens; metered games show "No game time remaining" (not an error, not
"temporarily unavailable"); SCRAPLINE and Rfun Studio are not metered. PASS / FAIL.

Report the sheet as is: a FAIL with its device and build is more useful than a retest that hides it.

Results sheet (copy per device):

| Test | Build | PASS / FAIL | Note |
| --- | --- | --- | --- |
| 1 Load | | | |
| 2 Pause | | | |
| 3 Resume | | | |
| 4 Full screen | | | |
| 5 Short loss | | | |
| 6 Long loss | | | |
| 7 Sleep | | | |
| 8 Another device | | | |
| 9 Out of time | | | |
| 10 New time | | | |
| 11 Totals | | | |
| 12 Separate accounts | | | |
| 13 Sign out | | | |
| 14 Zero balance | | | |
