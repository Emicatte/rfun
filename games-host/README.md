# Games host

Serves the Unity WebGL games (all from Game Surge Studios; the full list is `GAMES` in `public/player.js`) from **their own origin**. The portal
shows them in an iframe (`launchMode: "frame"`); it never serves them itself.

Why a separate origin: the builds are third-party compiled code and they keep saves in
IndexedDB. On the portal's origin they would need `allow-same-origin` next to our session and
APIs; with an opaque sandbox their saves would not work. On their own origin they get their own
storage and nothing of ours.

```
public/
  player.html, player.js, player.css   our page: fits the canvas to the frame, reports load state
  emoji-down-the-hill/                 GSS-0002_EmojiDownTheHill.zip, unchanged (Unity 6, gzip build)
  shootyclocks/                        GSS-0003_ShootyClocks.zip, unchanged (Unity 6, gzip build)
  jellymerge/                          GSS-0001_JellyMerge.zip, unchanged (Unity, gzip build; file
                                       names keep Unity's space, requested as %20)
  endless-turns/                       GSS-0004_EndlessTurns.zip, unchanged (Unity 6, gzip build)
  minesweeping/                        GSS-0005_Minesweeping.zip   } came uncompressed: stored as
  stack-it/                            GSS-0006_StackIt.zip        } .br by tools/brotli.mjs (same
  bicycles-race/                       GSS-0008_BicyclesRace.zip   } bytes once the browser decodes)
  ball-sort/                           GSS-0009_BallSort.zip, unchanged (gzip build)
  rainbow-jump/                        GSS-0010_RainbowJump.zip    } uncompressed: stored as .br
  tomino/                              GSS-0011_Tomino.zip         } (see Pre-compressed builds)
  arrow-escape/                        GSS-0019_ArrowEscape.zip: WebGL part only (the ZIP also held a
                                       Windows build); uncompressed, hashed names → stored as .br
  color-connect-3d/                    GSS-0020_ColorConnect3D.zip: .unityweb (gzip with Unity's
                                       marker), stored as .gz, same bytes; older loader (blob)
  card-stack/                          GSS-0021_CardStack.zip     } uncompressed → .br; an unused
  hexagon-stack/                       GSS-0022_HexagonStack.zip  } "PuzzleGame" build not copied
  …                                    GSS-0023…0040 (2026-12-04), see player.js
  perfect-hotel/                       GSS-0041_Perfect_Hotel.zip: uncompressed → stored as .br
  prison-escape-plan/                  GSS-0042_Prison_Escape_Plan.zip  } unchanged, gzip
  stamp-it/                            GSS-0043_Stamp_It.zip            }
  war-friends/                         GSS-0044_War_Friends.zip         }
  zombie-drive/                        GSS-0045_Zombie_Drive.zip: unchanged, Brotli as delivered
  rescue-hero-2/                       GSS-0046_RescueHero2.zip         } unchanged, gzip (file
  zigzag-infinite-runner/              GSS-0047_ZigzagInfiniteRunner.zip} names say GSS-0045 and
  master-gun/                          GSS-0049_MasterGun.zip           } GSS-0036); Zigzag is landscape
                                       (GSS-0048 Archero not added: the build is Habby's own game)
headers.mjs                            the response headers, shared by:
serve.mjs                              local server (no dependencies)
write-vercel-json.mjs                  -> vercel.json for a production deployment
```

The `index.html` Unity exported is kept in each folder for reference; players use
`/player.html?game=<id>`, which loads the same `Build/` files with the same config but a canvas that
keeps the game's aspect ratio (Unity's template fixes it at 450x800 px and adds a Unity footer).

## Phones

iOS Safari reloads a page that goes over its memory limit, with no error ("A problem repeatedly
occurred"). Builds that keep textures uncompressed or in DXT (which phones expand to full size) can
reach it; the two that did, Pizza Panic and DominoBreak, were removed from Rfun on 2026-12-04, and
no game served today has a phone variant. For a build that needs one, on a phone (coarse pointer, or an iPhone/iPad/Android user agent;
`?device=phone|computer` overrides) the player loads:

- `*.phone.data[.br]`: the same data file with those textures re-encoded as ASTC 4x4, the format
  phones decode in hardware (Unity's own way to ship mobile textures: same engine, other data file).
  Made with `python games-host/tools/phone-textures.py <in.data[.br]> <out.data[.br]>` (needs
  UnityPy and brotli). On Pizza Panic this took textures from 387 to 105 MB and the heap after
  Start from 504 to 240 MB. Texture quality ~45-60 dB PSNR.
- `phoneCodeUrl`: the same module with the heap starting at its full size
  (`node games-host/tools/presize-heap.mjs <in> <out> 256`), so it never grows in steps.
- at most 1.5 device pixels per CSS pixel (Unity would use 3 on an iPhone).

`?debug=1` shows profile, heap, pixel ratio, ASTC support and the data file in a corner.

## Local

```bash
npm run dev:games                       # http://localhost:3400, frameable by localhost:3000/3100/3200
PORTAL_ORIGINS="http://localhost:3000" GAMES_PORT=3400 node games-host/serve.mjs
```

The portal finds it through `GAMES_HOST_URL` (default `http://localhost:3400`).

## Headers that matter

| | |
|---|---|
| `*.br` | `Content-Encoding: br` and the type of the inner file |
| `*.wasm`, `*.wasm.br` | `Content-Type: application/wasm` (streaming compilation) |
| CSP | `script-src 'self' 'wasm-unsafe-eval'`, no inline script, `connect-src 'self'`, `frame-ancestors` = portal origins |
| `Permissions-Policy` | camera, microphone, geolocation, payment off |
| `Cache-Control: no-cache` | file names are not content-hashed; revalidate with ETag |

`connect-src 'self'` blocks Unity's built-in Analytics calls
(`config.uca.cloud.unity3d.com`, `cdp.cloud.unity3d.com`). The game works without them. Allowing them
is a decision for the game's owner and needs a privacy notice and consent first.

### Game Surge Studios' control panel (the one outside address)

The Game Surge Studios games (GSS-0001 JellyMerge, GSS-0002 Emoji Down The Hill, GSS-0003
ShootyClocks, GSS-0004 EndlessTurns, GSS-0005 Minesweeping, GSS-0006 Stack It, GSS-0008 Bicycles
Race, GSS-0009 Ball Sort, GSS-0010 Rainbow Jump, GSS-0011 Tomino, GSS-0019 Arrow Escape, GSS-0020
Color Connect 3D, GSS-0021 Card Stack, GSS-0022 Hexagon Stack, and every later GSS game: all entries with
`studioPanel: true` in player.js) talk to their studio's Firebase Realtime Database,
`https://panelstatus-default-rtdb.firebaseio.com`:

- `Games/<game>/ServiceStatus.json`, read before the game starts and then every second or two.
  `0` = available, `1` = the game shows "The service is currently unavailable!" (the studio's
  switch). Missing or unreadable at start: Emoji Down The Hill and ShootyClocks stay on their
  loading screen with Retry; JellyMerge starts anyway.
- `Games/<game>/Players/<device id>/GameplayTime.json`: play time, under a random device id the
  build generates and keeps in the browser.

The owner allowed this on 2026-11-20. So `connect-src` (headers.mjs, `STUDIO_PANEL`) has that one
origin, and `player.js` lets only games flagged `studioPanel: true` use it; any other Firebase
call, or one from another game, fails as a network error. The games' catalog pages say that play
time goes to the studio. On 2026-11-20 the live panel answered `0` for the first three games, on 2026-11-25 for
Minesweeping and Bicycles Race (checked from a real browser). Tests
never reach it: `tests/e2e/helpers.ts` stands in for it with the same answer.

JellyMerge does not keep its level across a reload, with Unity's own `index.html` too: that is the
build's behaviour, not the player's.

## Production

Live at https://rworld-games.vercel.app (Vercel project `rworld-games`, root directory `games-host`,
no build step, output `public`). If the portal's domain changes, regenerate
the config: `PORTAL_ORIGINS="https://<portal>" npm run games:vercel-json`.

## Play grants (game time)

When the portal meters game time (docs/GAME_TIME.md) it loads `player.html?game=<id>&grant=<grant>`;
`player.js` sends the grant with the engine file (`*.framework.js*`) and `grant.mjs` checks it:
HMAC with `GAME_GRANT_SECRET`, this game only, 5 minutes. Without the secret nothing is checked;
with `GAME_GRANT_REQUIRED=1` engine files without a grant get 403.

On Vercel the same check runs in `middleware.js` (Routing Middleware, matcher `/:game/Build/:file*`,
so it is invoked once per game load for the engine file and passes everything else through). It does
nothing until `GAME_GRANT_SECRET` is set on this project.

`player.js` also tells the portal that someone is playing: `{type: "rworld:input"}` after an input
event (at most every 2 s, nothing about the event itself), and `input: true` in its state messages.
The portal pauses a metered game that gets no input for a minute (docs/GAME_TIME.md, Client policy).

The portal may also post `{type: "rworld:pause"}` / `{type: "rworld:resume"}`: `player.js` stops and
restarts Unity's main loop (`Module.pauseMainLoop` / `resumeMainLoop`, present in all builds here),
suspends and resumes the game's Web Audio contexts, and stops input events before they reach the game
while paused. It answers `{type: "rworld:paused", paused, supported}`; the portal closes the session
of a build that cannot pause. `tests/e2e/unity-matrix.spec.ts` measures all of this per build.

## Adding another Unity build

Unzip it into `public/<id>/` without changing anything, add an entry to `GAMES` in `player.js`
with the values from its exported `index.html`, then add the product in the admin with
launch mode "Played here, served by the games host" and URL `<games host>/player.html?game=<id>`.

### Pre-compressed builds

Minesweeping, Stack It, Bicycles Race, Rainbow Jump and Tomino came as uncompressed builds (45–76 MB each). Their
`.data`, `.framework.js` and `.wasm` are stored Brotli-compressed (`node games-host/tools/brotli.mjs
<files>`, quality 11; 30–70 % smaller for data, about 1/6 for wasm) and served with
`Content-Encoding: br`: the browser decodes them, so the game gets byte-identical files (checked
against the originals, and in `tests/unit/games-host.test.ts`). Bicycles Race's data stays 28 MB
(textures and sound are already compressed).

### Input in headless Chrome

Minesweeping's tiles and Bicycles Race's Play button react to a real pointer (tested in a desktop
browser on 2026-11-25) but not to Playwright's synthetic mouse in headless Chrome, so the e2e tests
stop at their menus (Easy, the how-to-play screens). Their play screenshots were taken in a desktop
browser.

### Tomino's loader and the CSP

Tomino was exported with an older Unity loader that downloads `framework.js`, wraps it in a Blob and
runs it from a `blob:` URL. The games host's CSP allows scripts only from its own origin, so that
script was blocked (the game stopped at 90 %). Instead of adding `blob:` to `script-src` for every
game, `player.js` flags Tomino (and Color Connect 3D, same loader) with `frameworkFromBlob: true` and hands the loader the file's own
URL for that one Blob: the same framework.js runs, from the server, under the strict CSP.

Tomino is played with the keyboard (arrows, Space). Its touch controls could not be checked
(no real browser or phone was available on 2026-11-26), so the catalog lists it for computers only.
