# Games host

Serves the Unity WebGL games (DominoBreak, Pizza Panic, JellyMerge, Emoji Down The Hill, ShootyClocks) from **their own origin**. The portal
shows them in an iframe (`launchMode: "frame"`); it never serves them itself.

Why a separate origin: the builds are third-party compiled code and they keep saves in
IndexedDB. On the portal's origin they would need `allow-same-origin` next to our session and
APIs; with an opaque sandbox their saves would not work. On their own origin they get their own
storage and nothing of ours.

```
public/
  player.html, player.js, player.css   our page: fits the canvas to the frame, reports load state
  dominobreak/                         Dominos.zip, unchanged (Unity 6000.0.59f2, uncompressed build)
  pizza-panic/                         PizzaPanicWebGL.zip, unchanged (Brotli build), plus
                                       Build/PizzaPanicWebGL.mobile.wasm.br for phones (below)
  emoji-down-the-hill/                 GSS-0002_EmojiDownTheHill.zip, unchanged (Unity 6, gzip build)
  shootyclocks/                        GSS-0003_ShootyClocks.zip, unchanged (Unity 6, gzip build)
  jellymerge/                          GSS-0001_JellyMerge.zip, unchanged (Unity, gzip build; file
                                       names keep Unity's space, requested as %20)
headers.mjs                            the response headers, shared by:
serve.mjs                              local server (no dependencies)
write-vercel-json.mjs                  -> vercel.json for a production deployment
```

The `index.html` Unity exported is kept in each folder for reference; players use
`/player.html?game=<id>`, which loads the same `Build/` files with the same config but a canvas that
keeps the game's aspect ratio (Unity's template fixes it at 450x800 px and adds a Unity footer).

## Phones

iOS Safari reloads a page that goes over its memory limit, with no error ("A problem repeatedly
occurred"). The cause is in the builds: Pizza Panic keeps 387 MB of textures uncompressed (RGBA32,
mostly customer animation frames) and its heap reaches ~500 MB after Start; DominoBreak uses DXT,
which phones expand to full size. On a phone (coarse pointer, or an iPhone/iPad/Android user agent;
`?device=phone|computer` overrides) the player loads:

- `*.phone.data[.br]`: the same data file with those textures re-encoded as ASTC 4x4, the format
  phones decode in hardware (Unity's own way to ship mobile textures: same engine, other data file).
  Made with `python games-host/tools/phone-textures.py <in.data[.br]> <out.data[.br]>` (needs
  UnityPy and brotli). Pizza Panic: textures 387 -> 105 MB, heap after Start 504 -> 240 MB;
  DominoBreak: 70 -> 30 MB, heap 138 -> 115 MB. Texture quality ~45-60 dB PSNR.
- Pizza Panic's `PizzaPanicWebGL.phone.wasm.br`: the same module with the heap starting at 256 MB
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
| `*.br` | `Content-Encoding: br` and the type of the inner file (Pizza Panic is a Brotli build without decompression fallback) |
| `*.wasm`, `*.wasm.br` | `Content-Type: application/wasm` (streaming compilation) |
| CSP | `script-src 'self' 'wasm-unsafe-eval'`, no inline script, `connect-src 'self'`, `frame-ancestors` = portal origins |
| `Permissions-Policy` | camera, microphone, geolocation, payment off |
| `Cache-Control: no-cache` | file names are not content-hashed; revalidate with ETag |

`connect-src 'self'` blocks Pizza Panic's built-in Unity Analytics calls
(`config.uca.cloud.unity3d.com`, `cdp.cloud.unity3d.com`). The game works without them. Allowing them
is a decision for the game's owner and needs a privacy notice and consent first.

### Game Surge Studios' control panel (the one outside address)

The three Game Surge Studios games (GSS-0001 JellyMerge, GSS-0002 Emoji Down The Hill, GSS-0003
ShootyClocks) talk to their studio's Firebase Realtime Database,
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
time goes to the studio. On 2026-11-20 the live panel answered `0` for all three games. Tests
never reach it: `tests/e2e/helpers.ts` stands in for it with the same answer.

JellyMerge does not keep its level across a reload, with Unity's own `index.html` too: that is the
build's behaviour, not the player's.

## Production

Live at https://rworld-games.vercel.app (Vercel project `rworld-games`, root directory `games-host`,
no build step, output `public`). Vercel compresses the uncompressed DominoBreak files with Brotli on
the way out (about 37 MB transferred instead of 77 MB). If the portal's domain changes, regenerate
the config: `PORTAL_ORIGINS="https://<portal>" npm run games:vercel-json`.

## Adding another Unity build

Unzip it into `public/<id>/` without changing anything, add an entry to `GAMES` in `player.js`
with the values from its exported `index.html`, then add the product in the admin with
launch mode "Played here, served by the games host" and URL `<games host>/player.html?game=<id>`.
