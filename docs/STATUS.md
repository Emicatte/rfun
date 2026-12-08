# Status — milestone 1 (2026-11-12)

Legend: **COMPLETE** built and tested · **PARTIAL** built, with a stated gap · **NOT IMPLEMENTED** ·
**NOT VERIFIED** built but not checked where it matters.

## Deliverables

| # | Deliverable | State | Evidence / gap |
|---|---|---|---|
| 1 | Portal source code | COMPLETE | This repo, own workspace; Rfun and SCRAPLINE untouched |
| 2 | Homepage | COMPLETE | Featured hero (real clips), bento, play-now list, Rfun band, categories, release log; e2e + screenshots at 1440/1280/768/390 |
| 3 | Product catalog | COMPLETE | DB-backed, search/filters in URL, empty/loading states, public API; unit + e2e |
| 4 | Title pages | COMPLETE | Media, gallery, controls, details incl. operator fields, related; unpublished → real 404 |
| 5 | Rfun integration | PARTIAL | Showcase + launch to its site work (e2e with the site stubbed). Shared login with Rfun not implemented (needs Rfun changes) |
| 6 | Multiplayer integration | PARTIAL | Catalog entry, real captures, launch to https://2dgame-8ds5.vercel.app (e2e with the site stubbed). No "back to portal" link inside the game |
| 7 | Shared authentication | PARTIAL | OIDC relying party with PKCE/nonce/UserInfo, sessions, admin roles, account deletion: tested with the dev IdP. Production IdP not chosen; product linking not implemented |
| 8 | Recharge API contract | COMPLETE (proposal) | docs/RECHARGE_CONTRACT.md; webhook, state machine, idempotency, reconciliation tested. Real provider: NOT IMPLEMENTED |
| 9 | Admin panel | COMPLETE | Product CRUD with validation, publish/status/feature toggles, categories, health probes, audit log; e2e |
| 10 | Local development | COMPLETE | No Docker: PGlite + dev IdP; README |
| 11 | Production deployment config | PARTIAL | vercel.json, migrations, seed, env reference; production build and node-postgres path tested locally. Not deployed (needs your OK) |
| 12 | Architecture docs | COMPLETE | docs/ARCHITECTURE.md |
| 13 | Acquirer technical summary | COMPLETE (draft) | docs/ACQUIRER_SUMMARY.md, implemented vs planned, nothing fabricated |
| 14 | Automated test results | COMPLETE | Below |
| 15 | Known limitations | COMPLETE | Below |
| 16 | Next milestones | COMPLETE | Below |
| — | Additional game | COMPLETE | Ring Shift: original, embedded, sandboxed; plays on phone and desktop |

## Test results (this run)

- `npm run typecheck`: clean (TypeScript strict, `noUncheckedIndexedAccess`).
- `npm test`: **44/44 passed** (5 files). Launch policy and open-redirect cases, `returnTo`
  sanitising, webhook signature (tamper, wrong secret, stale both ways, malformed, rotation),
  recharge lifecycle (catalog price, duplicate events, double success, amount/currency mismatch,
  refund and reversal revoke, illegal transitions, provider isolation, time passes), catalog
  filters/visibility/ordering, admin role rule, rate limiter.
- `npm run test:e2e`: **20/20 passed** (desktop 1440×900 + Pixel 7), against `next dev` with the dev
  IdP and the sandbox, in-memory DB:
  home → Games → Multiplayer → detail → launch SCRAPLINE → back; Rfun launch to its own site;
  hero keyboard switching; search + empty state; embedded game in a sandboxed frame; OIDC sign-in,
  admin unpublish/republish (public page 404 while unpublished), audit log, sign-out; non-admins get
  404; sandbox recharge confirmed only via the signed webhook; bad launch/webhook/session inputs
  refused; nonce CSP present; no horizontal overflow on 7 pages at phone width; mobile menu;
  desktop-only game not launchable from a phone; phone-capable game playable from a phone.
- Manual checks: production build (`next build`) compiles; `next start` in production mode
  hydrates under the nonce CSP (hero tabs, search, embedded game); sandbox and plain-http IdP are
  refused in production; migrations + seed + server through `node-postgres` (PGlite wire server
  standing in for Postgres).

## NOT VERIFIED

- That https://2dgame-8ds5.vercel.app currently serves SCRAPLINE 0.9.0 (features listed come from
  the repository at 0.9.0) and that https://rframe.vercel.app is up: this environment cannot reach
  them. The admin overview probes both health endpoints live once deployed.
- A real PostgreSQL server (tested through a Postgres-protocol stand-in) and a real hosted IdP.
- Real phones and Safari (tested with Chrome device emulation only).
- Performance on low-end hardware; Lighthouse not run.
- Shared rate limiting through Upstash (code path written, not exercised).

## Known limitations

- Products opened by redirect have no in-product "back to portal" link yet.
- Rfun has its own accounts; one login across the portal and Rfun needs the IdP decision and an Rfun change.
- Entitlements for Rfun stay `delivery = pending`: Rfun has no grant endpoint yet.
- Media can only be assigned by path (files in `public/media`); no upload to a bucket.
- Legal pages say what is pending; company, support e-mail, terms and age ratings must come from the business.
- Pages are rendered per request (needed for the nonce CSP); add caching if traffic grows.
- The brand name is a placeholder; no domain was chosen or registered.

## Recommended next milestones

1. Choose the identity provider (docs/ARCHITECTURE.md §5) and deploy the portal to a preview.
2. Agree the recharge contract with the payments team; switch `RECHARGE_PROVIDER=http` in a test environment.
3. In Rfun (with its owners): "Sign in with RWorld", explicit account linking, entitlement grant endpoint.
4. In SCRAPLINE: an optional "Back to RWorld" link (only when opened from the portal).
5. Fill in operator, seller of record, countries and age ratings per product; publish legal pages.
6. Media upload to a bucket from the admin; real-device and Lighthouse pass.

## Redesign — light design system (2026-11-13)

Visual system replaced (see docs/DESIGN_SYSTEM.md); no backend, schema, auth, launch, recharge or
admin logic changed. Rfun's repository and deployment were not touched; the portal's `/rfun` page
was reduced to a gateway and still launches `https://rframe.vercel.app/` through `/play/rfun`.

- `npm run typecheck`: clean. `npm test`: 44/44. `npm run test:e2e`: 20/20 (assertions updated for
  the new hero heading and card-based catalog; behaviour under test unchanged). `next build`: compiles.
- Production mode (`next start`): all public pages 200, no console errors, hero tabs work under the
  nonce CSP, Archivo served with the width axis.
- Screenshots reviewed: home at 1440 / 1280 / 390, catalog 1440 / 390, SCRAPLINE page 1440 / 390,
  Rfun gateway, support, privacy, profile (signed in and out), arcade, admin overview / products /
  edit, mobile menu open, keyboard focus, card hover, empty search. No horizontal overflow at any width.
- Not verified: real phones and Safari, Lighthouse scores, colour contrast of the in-game media
  (owned by the games).

## Visual refinement and two Unity games (2026-11-13, second pass)

Design: forest-green accent and warm light palette, Onest, rebuilt home (five sections with one job
each), curated catalog cards with a direct Play, title pages with a large Play and phone-shaped
screenshots, lighter Rfun page; no magenta left in the portal UI. See docs/DESIGN_SYSTEM.md.
Backend unchanged except the new **frame** launch mode (no migration: `launch_mode` is text) and
"New on RWorld" ordering by `createdAt`. Rfun's repository and deployment were not touched.

| Item | State | Evidence / gap |
|---|---|---|
| DominoBreak (Unity 6000.0.59f2, v1.0) | COMPLETE locally | Loads, menu → gameplay (score counting, chain falls), pause menu, audio context running and sounds started, best score kept across a reload (IndexedDB on the games host origin); e2e desktop launch → play → back |
| Pizza Panic (Unity 6000.0.59f2, v1.4, Brotli) | COMPLETE locally | Loads, Start → order card → sauce, cheese, topping by drag → Cook → Serve → "Order correct, +10$, +15 s" → next order; timer run-out → Game Over; e2e desktop and phone (touch) |
| Games host | PARTIAL | `games-host/` serves the builds unchanged with the right headers; tested locally. Not deployed: needs its own deployment and `PORTAL_ORIGINS` (committed `vercel.json` uses the placeholder `https://rworld.example`, so framing is refused until regenerated) |
| Frame launch mode | COMPLETE | `checkLaunch` frame rules (trusted frame origins, https outside dev, never the portal's origin) with unit tests; CSP `frame-src` lists the games host; in production an http games host is refused (verified: 502 `launch_refused`) |

Test results (this pass):
- `npm run typecheck`: clean. `npm test`: **64/64** (6 files; new: frame-mode policy, games host
  headers and CSP, build files referenced by the player exist, seed launchability with an https host).
- `npm run test:e2e`: **27/27** (desktop 1440×900 + Pixel 7), including both Unity games loaded
  from the games host, played past their menus, frame shape and fit, games host headers, Pizza
  Panic by touch on the phone profile, no overflow on 9 pages at phone width.
- `next build` compiles; `next start` against a Postgres-protocol stand-in: all public pages 200,
  no console errors, search hydrates under the nonce CSP, Onest served.
- Visual QA (screenshots reviewed): home, catalog, SCRAPLINE, Pizza Panic, DominoBreak and Rfun
  pages at 1440 / 1280 / 768 / 390, no horizontal overflow and no clipped headings at any width;
  keyboard focus on the shelf and buttons, card hover, reduced motion (animations 1 ms); support,
  legal, profile (signed in and out), 404, sign-in error, admin overview and products.

Found while integrating (left as they are; they are in the builds):
- Pizza Panic calls Unity Analytics (`config.uca.cloud.unity3d.com`, `cdp.cloud.unity3d.com`) on
  start; the games host CSP blocks it and the game works without it. It also logs an
  `ArgumentNullException` from `Activator.CreateInstance` at start, the same with Unity's own
  template and no CSP. The build includes Unity Purchasing 5.1.2; no store appeared in testing.
- DominoBreak includes the Facebook and GameAnalytics SDKs; no outside requests were seen.
- DominoBreak shows an FPS counter in its HUD; the screenshots read 1–4 FPS because they were taken
  with software rendering.

NOT VERIFIED: real phones and tablets (Chrome emulation only), Safari and Firefox, performance on
real GPUs (only SwiftShader), how DominoBreak is steered beyond tapping to start (no documentation
in the build; the title page only lists verified controls), the games host on Vercel.

Decisions for the business: confirm the right to distribute DominoBreak (the build names
StareOutGames) and Pizza Panic (company field left at Unity's "DefaultCompany"), age ratings, and
whether Pizza Panic's analytics should ever be allowed (needs a privacy notice and consent).

## Deployment (2026-11-13, evening)

Live on Vercel (team `emiliocatteddu-6382's projects`, Hobby) from GitHub `Emicatte/rfun`:
- Portal: https://rworld-portal.vercel.app, showcase mode (in-memory catalog, sign-in and admin off).
- Games host: https://rworld-games.vercel.app, framable only by the portal.

Checked on the live sites: home renders with all five titles; `/play/pizza-panic` lands on
`/arcade/pizza-panic` and the Unity game reaches its menu inside the portal frame (sandbox
`allow-scripts allow-same-origin allow-pointer-lock`, frame on the games host origin); DominoBreak's
player reaches "ready" on the games host; the games host serves `application/wasm` and
`Content-Encoding: br` for the Brotli build, the CSP with `frame-ancestors` = the portal, and the
Permissions-Policy. Build logs: migrations skipped as intended, `next build` clean.

Not checked live: playing DominoBreak through the portal frame (the same path as Pizza Panic, tested
locally), real phones.

Fixes after the first live check (reported from the browser console):
- Ring Shift showed a blank page on Vercel: its static folder `public/arcade/ring-shift/` was served
  as the directory index for `/arcade/ring-shift`, shadowing the player page (relative `game.js` and
  `style.css` then resolved to `/arcade/…` and failed under the portal CSP). The static game moved
  to `/embed/ring-shift/`; the launch policy only accepts `/embed/<slug>/…` for embedded games. A
  local `var/pglite` created before this change still holds the old path: delete it to re-seed.
- Pizza Panic printed CSP errors for Unity Analytics on every start: the player page now answers
  `*.unity3d.com` requests itself with an empty response, so nothing is sent and nothing is logged.
- Both Unity games printed a deprecation warning about `JS_FileSystem_Sync`: the player now sets
  `autoSyncPersistentDataPath: true` (best score still survives a reload, checked).
- Left as they are, from inside the builds: Pizza Panic's `ArgumentNullException … Activator.CreateInstance`
  at start (same with Unity's own template), `DontDestroyOnLoad` warnings, Unity info logs. Fixing
  them needs the Unity projects. Console errors from browser extensions (wallet extensions injecting
  scripts) are not from the site.

## Phones, full screen and loading speed (2026-11-13, night)

Reported from a phone: Pizza Panic and DominoBreak load, then tapping Start reloads the page, again
and again; pages are slow to open; no full screen.

- Reloads on phones: that is iOS Safari's memory watchdog (it reloads the page with no error).
  Measured in Chrome with an iPhone profile: Pizza Panic's heap grows from 32 MB to ~500 MB in steps
  when Start loads its scene (~140 MB for DominoBreak), and both builds use desktop texture
  compression that iPhones decode to full size. Now, on phones only, the player renders at 1.5 device
  pixels per CSS pixel at most (was 3 on iPhones) and Pizza Panic loads the same module with a 512 MB
  starting heap, so Start no longer grows it (`games-host/README.md`, "Phones"). Checked in Chrome
  with phone emulation: heap stays at 512 MB through Start, both games play. NOT VERIFIED on a real
  iPhone or Android phone: the remaining fixes (ASTC textures, smaller heap) need the Unity projects.
- Full screen: the button is now on every screen size, phones included. Real full screen where the
  browser allows it; on iPhone, where Safari cannot full-screen a page element, the game fills the
  window above the site header. A slim bar keeps Restart and "Exit full screen". The game keeps
  running when entering and leaving.
- Slow pages: the live site took ~7 s for the first page after a pause (a cold server creating its
  in-memory Postgres: initdb, migrations, seed; ~6 s on `/api/health`), ~150 ms after that. The
  build now saves that database (`npm run db:snapshot`) and a cold server loads it: locally the first
  request went from 3.0 s to 1.1 s. Home and catalog also show a placeholder at once (not the pages
  that can answer 404: a loading state starts the response with 200). With a real
  Postgres (`DATABASE_URL`) the snapshot is skipped and cold starts only open a connection.

Follow-up (2026-11-14): the iPhone still showed "A problem repeatedly occurred" on Pizza Panic. The
real weight was the textures (387 MB uncompressed in Pizza Panic). Phones now get ASTC copies of
both data files and Pizza Panic a 256 MB starting heap instead of 512 MB (games-host/README.md,
"Phones"). Checked in Chrome with phone emulation: both games render correctly, heap 240 MB and
115 MB after Start. Still NOT VERIFIED on a real iPhone.

## JellyMerge (2026-11-19)

Third Unity game, from GSS-0001_JellyMerge.zip (Unity 6, gzip build, company "gamesurgestudio",
v1.0.0), added the same way as the other two: build unchanged in `games-host/public/jellymerge/`,
an entry in `player.js`, a catalog entry (`puzzle`, `casual`; desktop, tablet, phone; featured
rank 35). No change to the portal's logic or architecture, and none to the game.

- Plays: swipe to start, swipe to slide both jellies; levels 1 and 2 completed in tests, level 3
  reached. Heap about 96 MB, so no phone variant is needed (texture formats not changed).
- The build polls its developer's Firebase (service status and play time per device): failed in
  the player as a network error, never sent (games-host/README.md).
- Progress is not kept across a reload, also with Unity's own page; the catalog says so.
- Media: five screenshots and a cover captured from the build in headless Chrome.
- Open: distribution rights for JellyMerge (gamesurgestudio), as for the other two Unity games.

## Emoji Down The Hill and ShootyClocks (2026-11-20)

GSS-0002 and GSS-0003 from Game Surge Studios (Unity 6, gzip builds), added like JellyMerge: builds
unchanged in `games-host/public/`, entries in `player.js`, catalog entries (Emoji Down The Hill:
arcade, casual; ShootyClocks: arcade, puzzle; desktop, tablet, phone; featured 45 and 55).

- Both refuse to start without their studio's control panel (Firebase ServiceStatus). The owner
  allowed it: one origin added to the games host's `connect-src`, usable only by the three Game
  Surge games (games-host/README.md). JellyMerge now reaches it too and reports play time.
- Played in tests with a stand-in panel answering like the live one (0 = available): Emoji Down
  The Hill hops and ends a run; ShootyClocks Endless scores and Quest shows its 20 levels.
- Heap about 67 MB each: no phone variant needed.
- ShootyClocks' build names "DefaultCompany"; its loading screen shows Game Surge Studios.
- Open: distribution rights from Game Surge Studios; mention the play-time reporting in the
  privacy notice.

## Rfun at rfun.io (2026-11-20)

The platform is now **Rfun**, at https://www.rfun.io (domain bought on Vercel; rfun.io redirects
to www). The AI studio that was listed as "Rfun" is shown as **Rfun Studio** (same product, slug
`rfun`, page `/rfun`; its own site still says Rfun). Every user-facing name reads `BRAND.name`.
The games host allows framing from www.rfun.io, rfun.io and the old rworld-portal.vercel.app.
`APP_ORIGIN=https://www.rfun.io` on the `rworld-portal` project (Production and Preview), set on
2026-11-20 from the Vercel dashboard (the session's Vercel API access cannot change environment
variables). `NEXT_PUBLIC_BRAND_NAME` is not set there, so the code default "Rfun" applies.

## Nine languages (2026-11-20)

The portal speaks English, Italiano, Español (es-419), Português (pt-BR), Türkçe, Русский, Deutsch,
Français and العربية (right to left, Noto Sans Arabic, Latin digits). Language menu in the header
(and in the phone menu); choice kept in a `lang` cookie, else the browser's language, else English.
Same URLs in every language. All interface texts, page titles, the 404, the legal pages and the
whole catalog (categories, taglines, descriptions, highlights, controls, notes, captions) are
translated; dates, numbers, plurals and prices follow the language.

Debug session (`tests/e2e/i18n.spec.ts`): 21 pages × 9 languages, plus signed-in profile in all 9,
a sandbox recharge in Italian and Arabic, language switching, Accept-Language, and a 360 px phone
check in de/ru/ar/pt. Found and fixed during the session:
- Russian "Конфиденциальность" ran off a phone screen (headings now wrap long words);
- on phones the home page's "added on <date>" was cut off in German (now on its own line);
- the homepage art labels ("In-engine capture", "AI sample") were still in English.

Stays in English on purpose: image alt texts, Rfun Studio's sample prompts, map and mode names
(Desert Outpost, Endless, Quest), product names, and the dev-only sandbox pages. The games keep
their own in-game language. Open: a native review of the translations, above all the legal pages
(written by Claude, not by a translator or a lawyer).

## Four more Game Surge Studios games (2026-11-25)

GSS-0004 EndlessTurns, GSS-0005 Minesweeping, GSS-0006 Stack It and GSS-0008 Bicycles Race, added
like the first three: builds unchanged in `games-host/public/<slug>/`, entries in `player.js`
(`studioPanel: true`), catalog entries with media captured from the builds, translations in all
nine languages, art on the home page.

- EndlessTurns: tap to turn a ball at each corner of a wall (arcade, casual).
- Minesweeping: classic minesweeper, Easy/Medium/Hard (puzzle, casual).
- Stack It: drop sliding blocks on a tower, overhangs are cut (arcade, casual).
- Bicycles Race: a bicycle in highway traffic, swipe to change lane (action, arcade). Its title
  screen says "Highway Hustle"; the catalog uses the build's name. The build carries Unity Ads and
  share links (Twitter, Facebook, Play Store) code: on the web nothing reaches out (CSP, sandbox
  without popups), and no ad or purchase showed while playing.
- Three builds came uncompressed; stored as Brotli (games-host/README.md, "Pre-compressed builds").
- Played in a real browser from a preview deployment: Minesweeping (board, numbers, Game over) and
  Bicycles Race (tutorial, ride, crash, bicycle choice). In headless tests: all four start from their
  menus, the panel is read, no CSP violation, no page error.
- Tests: 114 unit, 62 e2e.
- Open: distribution rights from Game Surge Studios (as for the first three); the builds name
  "DefaultCompany" (EndlessTurns, Minesweeping, Stack It).

## Ball Sort, Rainbow Jump, Tomino (2026-11-26)

GSS-0009 Ball Sort (puzzle, casual: sort coloured balls into tubes; Easy/Medium/Hard with levels,
undo, restart), GSS-0010 Rainbow Jump (arcade, casual: tap to keep a ball climbing between moving
bars and blocks) and GSS-0011 Tomino (puzzle, arcade: falling blocks, keyboard) added like the
earlier Game Surge Studios games: unchanged builds (Rainbow Jump and Tomino stored as Brotli),
studio panel, catalog entries with media captured from the builds, nine languages, home art.

- Tomino needed `frameworkFromBlob` in player.js (games-host/README.md, "Tomino's loader and the
  CSP"); no CSP change.
- Tomino: keyboard verified in headless Chrome; touch not verified, so `supportedDevices` is
  computer only and phones see "needs a computer". To widen it, play it on a phone first.
- Ball Sort and Rainbow Jump were played through in headless Chrome (a level 1 solved, a run to 13).
- Tests: 120 unit, 68 e2e.

## Fix: black screen in full screen (2026-11-27)

Reported on Tomino: Full screen showed only black. Some Unity builds (Tomino, Ball Sort) have
"Run In Background" off, so they stop drawing while their window is not focused. The Full screen
button takes the focus, the new size clears the canvas, and the paused game never redraws it.
`ArcadePlayer` now gives the focus back to the game after entering full screen and after leaving it
with Esc (leaving with the button already did). Regression test in `tests/e2e/unity.spec.ts`
("a game that pauses without focus keeps drawing in full screen"; fails without the fix).
Tests: 120 unit, 69 e2e.

## Arrow Escape, Color Connect 3D, Card Stack, Hexagon Stack (2026-12-01)

GSS-0019 Arrow Escape (puzzle, casual: tap arrows in the right order so they slide off; level 1
won in the test), GSS-0020 Color Connect 3D (puzzle: swipe to grow a line of yellow cubes in a 3D
frame), GSS-0021 Card Stack (puzzle, casual: deal coloured cards and sort them; locked places with
a cash price) and GSS-0022 Hexagon Stack (puzzle, casual: drag hexagon stacks onto a board, same
colours side by side join and clear). Added like the earlier Game Surge Studios games, all devices.

- Packaging differed per ZIP: Arrow Escape also shipped a Windows build (only the WebGL part is
  copied) and hashed file names; Color Connect 3D came as `.unityweb` (gzip with Unity's marker),
  stored under `.gz` names so the host sends Content-Encoding (same bytes), and uses the older
  loader (`frameworkFromBlob`, like Tomino); Card Stack and Hexagon Stack carried an unused
  "PuzzleGame" build next to theirs (not copied) and a `google-services-desktop.json` with the
  studio panel's public Firebase client settings (kept, it is part of the build).
- Card Stack's moves (beyond Deal) and Color Connect 3D's exact goal could not be played through in
  headless Chrome, and no real browser was available: their texts describe what was seen on screen.
- Tests: 126 unit, 77 e2e (each game starts from its menu; touch taps on a phone for three of them).

## 2026-12-04: DominoBreak and Pizza Panic removed

Removed from Rfun at the owner's request: catalog entries (seed, homepage art, translations in 8
languages), their builds on the games host and their media. Their pages, `/play/<slug>` and
`/arcade/<slug>` now answer 404; the notes above about them are history. The homepage shelf is
SCRAPLINE, Rfun Studio, Ring Shift and JellyMerge; 17 titles remain.

## 2026-12-04: game time (branch feat/game-time, not deployed)

Central game time: balance in seconds per account, append-only ledger, server-timed sessions with
10 s heartbeats and 30 s leases, one open session per user, no-time dialog, partner/purchase/loyalty
foundations behind flags. Off by default (`GAME_TIME`); production needs PostgreSQL and sign-in
first. Details, flags and residual limits: docs/GAME_TIME.md. The games host's Vercel proxy for play
grants is written but not active.

Also fixed: screenshots without a caption showed their English description as a label in other
languages (gallery), and the language sweep flagged an empty string as an English leftover.

## 2026-12-08: eight more Game Surge Studios games (GSS-0041…0049)

Added like the earlier ones: builds unchanged in `games-host/public/<slug>/`, entries in `player.js`
(`studioPanel: true`), catalog entries with media captured from the builds, translations in all nine
languages, a "loads, starts from its menu and comes back" e2e test each.

| Game | Slug | Categories | Seen in headless Chrome |
|---|---|---|---|
| GSS-0041 Perfect Hotel | `perfect-hotel` | casual, strategy | Drag walks through the hotel; rooms cost cash, a wing opens at level 2. Came uncompressed: stored as Brotli |
| GSS-0042 Prison Escape Plan | `prison-escape-plan` | puzzle, casual | Play Game → level 1; a dragged route is drawn from the prisoner to the exit mark (the run along it was not seen) |
| GSS-0043 Stamp It | `stamp-it` | puzzle, casual | Play → board; swipes roll the stamp block and the move counter goes up |
| GSS-0044 War Friends | `war-friends` | action, arcade | Play → 15-second round; taps on the faces score |
| GSS-0045 Zombie Drive | `zombie-drive` | action, arcade | Start Run → drive; a drag steers; Run ended with score and best |
| GSS-0046 Rescue Hero 2 | `rescue-hero-2` | puzzle, casual | Title screen says "Hero Rescue"; Battle → level 1 "Collect the gold"; a pin pulled by touch |
| GSS-0047 Zigzag Infinite Runner | `zigzag-infinite-runner` | arcade, casual | Landscape (777×440). Title screen says "Highway Getaway!"; Go → the van runs, a tap turns it (software rendering is too slow to keep it on the road) |
| GSS-0049 Master Gun | `master-gun` | action | Tap to play → a Supply crate (helmet, vest, mystery item); headless clicks did not close it, so play past it was not seen |

- Perfect Hotel adds the first product in **Strategy**, so that category now shows in the catalog.
- New content note for Zombie Drive ("Cartoon zombies run over, with red splashes. No chat."), translated.
- Each build talks only to the studio panel (paths `Games/<name>/…`); no other outside request in
  the runs. Rescue Hero 2 carries Unity IAP code and Master Gun Unity Ads code: on the web nothing
  reaches out (CSP, sandbox) and no purchase or ad showed. Master Gun's StreamingAssets has a Firebase
  client config of a project named `master-gun-war-heroes` (package `com.FoxGames.MasterGunWarHeroes`)
  and Rescue Hero 2's names `com.hero.rescue.pull.the.pin.puzzle.free.action`: kept as delivered,
  the player blocks every Firebase origin but the panel.
- **GSS-0048 Archero was not added.** Its data names Habby's production servers
  (`api-archer.habby.mobi`, `receiver.habby.mobi`, `feedback.habby.fun`), Archero's own data tables
  and an "F4A" package: it is Habby's game, not a remake. To add it, the owner needs a licence
  from Habby.
- Open, as before: distribution rights from Game Surge Studios for all of their games; the names on
  the title screens of Rescue Hero 2 and Zigzag Infinite Runner differ from the ZIP names (the catalog
  uses the ZIP names, the descriptions mention the other).
- Production (commit 1e3804a): portal and games host deployed; the 8 catalog rows inserted by hand into
  Neon `rfun-production` (`insert … on conflict (slug) do nothing`, built from this seed with
  `GAMES_HOST_URL=https://rworld-games.vercel.app`). Checked on www.rfun.io: 47 titles, Strategy shows
  Perfect Hotel, the new pages in Italian, `/play/<slug>` asks to sign in (metered). Not played on
  production: that needs a signed-in account with game time.
- Tests: typecheck clean; 279 unit (11 skipped); e2e 95 passed, 20 skipped (on-request suites);
  `next build` ok.

## 2026-12-08: fix, game time charged while nobody played

Reported on www.rfun.io: the welcome credit (10 minutes) was gone after about 2 minutes of play. The
ledger shows one JellyMerge session on 2026-12-06, 13:54:59 → 14:04:59, heartbeats every 10 s to the
end: the page stayed open and visible, so the server charged the whole 600 s. Charging was right for
what it was told; the client never stopped a game nobody was playing (only a hidden tab paused it).

Fix: a metered game now pauses itself when nobody plays: no input in the game for 60 s
(`GAME_TIME_IDLE_SECONDS`), or its window in the background for 3 s. The games host player and Ring
Shift report that an input happened (`rworld:input`, at most every 2 s); the pause is the same real
pause as for a hidden tab, with the reason shown and Resume. Texts in nine languages; the /game-time
note says it. Tests: unit 280; e2e game-time 12/12 (new: idle and background pause on Ring Shift, input
reports from a Unity build keep it running).

