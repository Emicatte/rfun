// Verifies the play grants the portal signs (src/server/game-time/grant.ts). Web Crypto only, so
// the same code runs in the local server (serve.mjs) and in a Vercel routing proxy.

const enc = new TextEncoder();

function fromB64url(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/**
 * @returns {Promise<{ ok: true, session: string } | { ok: false, reason: string }>}
 */
export async function verifyGrant(grant, game, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof grant !== "string" || grant.length > 1024) return { ok: false, reason: "missing" };
  const [payload, sig, extra] = grant.split(".");
  if (!payload || !sig || extra !== undefined) return { ok: false, reason: "malformed" };
  let valid = false;
  try {
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    valid = await crypto.subtle.verify("HMAC", key, fromB64url(sig), enc.encode(payload));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (!valid) return { ok: false, reason: "signature" };
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (data?.v !== 1 || typeof data.e !== "number" || typeof data.s !== "string") return { ok: false, reason: "malformed" };
  if (data.g !== game) return { ok: false, reason: "game" };
  if (data.e < nowSeconds) return { ok: false, reason: "expired" };
  return { ok: true, session: data.s };
}

/** Engine files are the only gated ones: without the framework a build cannot start. */
export function gatedGame(pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null; // malformed escape: matches no file
  }
  const m = /^\/([a-z0-9-]+)\/Build\/[^/]*\.framework\.js(\.gz|\.br|\.unityweb)?$/.exec(path);
  return m ? m[1] : null;
}

/**
 * GAME_GRANT_SECRET unset and GAME_GRANT_REQUIRED unset: nothing is checked (today's behaviour).
 * Secret set: a grant, when present, must be valid; GAME_GRANT_REQUIRED=1 also refuses requests
 * without one. GAME_GRANT_REQUIRED=1 with no usable secret (unset or under 32 characters) fails
 * closed: engine files are refused (503) rather than served to anyone.
 * @returns {Promise<null | { status: number, reason: string, secret?: string }>} null = serve the file
 * (`secret` says only whether a misconfigured secret is unset or short, never its value)
 */
export async function checkRequest(url, env) {
  const secret = env.GAME_GRANT_SECRET;
  const required = env.GAME_GRANT_REQUIRED === "1";
  const game = gatedGame(url.pathname);
  if (!game) return null;
  if (!secret || secret.length < 32) return required ? { status: 503, reason: "misconfigured", secret: secret ? "short" : "unset" } : null;
  const grant = url.searchParams.get("grant");
  if (!grant) return required ? { status: 403, reason: "missing" } : null;
  const r = await verifyGrant(grant, game, secret);
  return r.ok ? null : { status: 403, reason: r.reason };
}
