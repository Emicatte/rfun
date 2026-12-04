import { createHmac } from "node:crypto";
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
