# Games host

Serves the Unity WebGL games (DominoBreak, Pizza Panic) from **their own origin**. The portal
shows them in an iframe (`launchMode: "frame"`); it never serves them itself.

Why a separate origin: the builds are third-party compiled code and they keep saves in
IndexedDB. On the portal's origin they would need `allow-same-origin` next to our session and
APIs; with an opaque sandbox their saves would not work. On their own origin they get their own
storage and nothing of ours.

```
public/
  player.html, player.js, player.css   our page: fits the canvas to the frame, reports load state
  dominobreak/                         Dominos.zip, unchanged (Unity 6000.0.59f2, uncompressed build)
  pizza-panic/                         PizzaPanicWebGL.zip, unchanged (Brotli build)
headers.mjs                            the response headers, shared by:
serve.mjs                              local server (no dependencies)
write-vercel-json.mjs                  -> vercel.json for a production deployment
```

The `index.html` Unity exported is kept in each folder for reference; players use
`/player.html?game=<id>`, which loads the same `Build/` files with the same config but a canvas that
keeps the game's aspect ratio (Unity's template fixes it at 450x800 px and adds a Unity footer).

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

## Production (not deployed)

1. Pick the portal's production origin and regenerate the config:
   `PORTAL_ORIGINS="https://<portal>" npm run games:vercel-json` (the committed file uses the placeholder
   `https://rworld.example`, so framing is refused until this is done).
2. Deploy this folder as its own project (root directory `games-host`, no build step, output `public`).
3. Set the portal's `GAMES_HOST_URL` to that deployment's https URL and re-seed or edit the two
   products' launch URLs in the admin.

## Adding another Unity build

Unzip it into `public/<id>/` without changing anything, add an entry to `GAMES` in `player.js`
with the values from its exported `index.html`, then add the product in the admin with
launch mode "Played here, served by the games host" and URL `<games host>/player.html?game=<id>`.
