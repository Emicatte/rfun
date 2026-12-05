import { createHmac, timingSafeEqual } from "node:crypto";
import { GRANT_TTL_SECONDS } from "./config";

/**
 * Play grant: a short-lived, signed permission to load one game for one session. The games host
 * checks it (games-host/grant.mjs) before serving the game's engine file, so a build cannot be
 * started from a bare URL. Format: base64url(JSON {v, s, g, e}) "." base64url(HMAC-SHA256).
 */
export function signGrant(input: { sessionId: string; game: string }, secret: string, now = new Date(), ttlSeconds = GRANT_TTL_SECONDS): string {
  const payload = Buffer.from(JSON.stringify({ v: 1, s: input.sessionId, g: input.game, e: Math.floor(now.getTime() / 1000) + ttlSeconds })).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

/** The games-host game id of a frame launch URL (…/player.html?game=<id>). */
export function frameGameId(launchUrl: string): string | null {
  try {
    const id = new URL(launchUrl).searchParams.get("game");
    return id && /^[a-z0-9-]{1,64}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function withGrant(launchUrl: string, grant: string): string {
  const u = new URL(launchUrl);
  u.searchParams.set("grant", grant);
  return u.toString();
}

export type GrantCheck = { ok: true; session: string } | { ok: false; reason: "missing" | "malformed" | "signature" | "game" | "expired" };

/** Same rules as games-host/grant.mjs (the games host checks Unity builds with that copy). */
export function verifyGrant(grant: string | null | undefined, game: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): GrantCheck {
  if (typeof grant !== "string" || grant.length > 1024) return { ok: false, reason: "missing" };
  const [payload, sig, extra] = grant.split(".");
  if (!payload || !sig || extra !== undefined) return { ok: false, reason: "malformed" };
  const want = createHmac("sha256", secret).update(payload).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, reason: "signature" };
  let data: { v?: unknown; s?: unknown; g?: unknown; e?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (data?.v !== 1 || typeof data.e !== "number" || typeof data.s !== "string") return { ok: false, reason: "malformed" };
  if (data.g !== game) return { ok: false, reason: "game" };
  if (data.e < nowSeconds) return { ok: false, reason: "expired" };
  return { ok: true, session: data.s };
}

/**
 * Games embedded from this site (/embed/<game>/) start from one script, game.js: like a Unity
 * engine file, it is the file the grant protects. Returns the game's directory name.
 */
export function embedEngineGame(pathname: string): string | null {
  const m = /^\/embed\/([a-z0-9-]+)\/game\.js$/.exec(pathname);
  return m ? m[1]! : null;
}

/** The directory of an embed launch path (/embed/<game>/index.html), the game id in its grants. */
export function embedGameId(path: string): string | null {
  const m = /^\/embed\/([a-z0-9-]+)\//.exec(path);
  return m ? m[1]! : null;
}
