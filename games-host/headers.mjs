// Response headers for the games host, shared by the local server (serve.mjs)
// and the generated Vercel config (write-vercel-json.mjs), so both behave the same.
//
// The games host is a separate origin on purpose: Unity builds run third-party
// compiled code, so they get their own origin (their own IndexedDB for saves)
// and never share an origin with the portal's session or APIs.

export const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

const ENCODINGS = { ".br": "br", ".gz": "gzip" };

/** Game Surge Studios' Firebase control panel (see connect-src below). */
export const STUDIO_PANEL = "https://panelstatus-default-rtdb.firebaseio.com";

/** Portal origins allowed to embed the games (CSP frame-ancestors). */
export function portalOrigins(env = process.env) {
  const raw = env.PORTAL_ORIGINS ?? "http://localhost:3000 http://localhost:3100 http://localhost:3200";
  return raw.split(/[\s,]+/).filter(Boolean);
}

export function contentSecurityPolicy(origins) {
  return [
    "default-src 'none'",
    // Unity compiles its WebAssembly module at runtime.
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    // The loader fetches its own build files and caches them in IndexedDB. One outside address:
    // the control panel of Game Surge Studios (JellyMerge, Emoji Down The Hill, ShootyClocks),
    // which their games read before starting (ServiceStatus) and send play time per device to.
    // Allowed by the owner on 2026-11-20; player.js lets only those games use it.
    // Nothing else: no analytics, no store, no remote config.
    `connect-src 'self' data: blob: ${STUDIO_PANEL}`,
    "worker-src 'self' blob:",
    `frame-ancestors 'self' ${origins.join(" ")}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

export function commonHeaders(origins) {
  return {
    "Content-Security-Policy": contentSecurityPolicy(origins),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
    // Builds may contain camera, microphone or payment code paths; none are needed.
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=()",
    // File names are not content-hashed, so always revalidate (ETag makes it cheap).
    "Cache-Control": "no-cache",
  };
}

/** Content-Type and Content-Encoding for a file path, e.g. "x.wasm.br". */
export function typeFor(pathname) {
  const lower = pathname.toLowerCase();
  const enc = Object.keys(ENCODINGS).find((ext) => lower.endsWith(ext));
  const inner = enc ? lower.slice(0, -enc.length) : lower;
  const dot = inner.lastIndexOf(".");
  const ext = dot >= 0 ? inner.slice(dot) : "";
  return {
    type: TYPES[ext] ?? "application/octet-stream",
    encoding: enc ? ENCODINGS[enc] : undefined,
  };
}
