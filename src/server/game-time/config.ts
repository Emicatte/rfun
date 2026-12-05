/**
 * Game time settings. Everything commercial is off unless switched on explicitly:
 *
 *   GAME_TIME=on        games launched inside the portal need a signed-in user with game time
 *   GAME_TIME=opt-in    (development and tests only) the same, for requests carrying the
 *                       rworld_game_time=1 cookie; refused in production
 *   GAME_TIME unset/off today's behaviour: games are free to play, nothing is metered
 *
 *   GAME_GRANT_SECRET           ≥32 chars, shared with the games host: signs the short-lived play
 *                               grants it checks before serving a game's engine file
 *   GAME_TIME_PARTNER_CREDITS=1 accepts signed partner events (also needs a partner configured)
 *   GAME_TIME_PARTNER_TOPUP_URL shows "Partner Top-Up" in the no-time dialog (only once approved)
 *   GAME_TIME_MOCK_PARTNER=1    development/test partner "mock"; refused in production
 *   GAME_TIME_PURCHASES=1       reserved for direct purchases (no provider or prices exist yet)
 *   GAME_TIME_PROMOTIONS=1      allows promotional credits (none are issued yet)
 *   GAME_TIME_LOYALTY=1         allows loyalty rewards (none exist yet; no wheel, no thresholds)
 *   GAME_TIME_POLICY            per-title FREE / METERED / DISABLED overrides (see contentPolicy)
 */

type Env = Record<string, string | undefined>;

/**
 * Heartbeat every 10 s; each one authorizes the game to run for 15 s more (the lease): the next
 * heartbeat plus 5 s for network delay and one quick retry. The lease is also the most a player
 * can be charged for time not played, when a page disappears without saying so (crash, power cut).
 */
export const HEARTBEAT_SECONDS = 10;
export const LEASE_GRACE_SECONDS = 5;
export const LEASE_SECONDS = HEARTBEAT_SECONDS + LEASE_GRACE_SECONDS;
/** A game that never reports ready is closed after this (loading is never charged). */
export const LOAD_TIMEOUT_SECONDS = 300;
/** A paused session is closed after this (nothing is held while paused). */
export const PAUSE_TIMEOUT_SECONDS = 1800;
/** Play grants only need to outlive the download of the engine file. */
export const GRANT_TTL_SECONDS = 300;

export const OPT_IN_COOKIE = "rworld_game_time";

export type GameTimeMode = "off" | "on" | "opt-in";

export function gameTimeMode(env: Env = process.env): GameTimeMode {
  const v = env.GAME_TIME?.trim().toLowerCase();
  if (v === "on") return "on";
  if (v === "opt-in") {
    if (env.NODE_ENV === "production") throw new Error("GAME_TIME=opt-in is for development and tests only");
    return "opt-in";
  }
  return "off";
}

/** Whether this request is metered. `cookie` is the value of OPT_IN_COOKIE, if any. */
export function gameTimeEnabled(cookie: string | undefined, env: Env = process.env): boolean {
  let mode: GameTimeMode;
  try {
    mode = gameTimeMode(env);
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "game_time_misconfigured", error: (err as Error).message }));
    return false;
  }
  return mode === "on" || (mode === "opt-in" && cookie === "1");
}

/**
 * Which titles game time applies to, in one place. FREE: launches as today. METERED: needs a
 * signed-in player with game time. DISABLED: not launchable while game time is on. Only titles
 * that run inside the portal (frame, embed) can be metered; asking for METERED on any other title
 * makes it DISABLED rather than silently free. The owner decides the classification: the entries
 * below only record what cannot be metered yet. GAME_TIME_POLICY="slug:FREE,slug:DISABLED"
 * overrides per deployment.
 */
export type ContentPolicy = "FREE" | "METERED" | "DISABLED";

export const CONTENT_POLICY: Readonly<Record<string, ContentPolicy>> = {
  // Runs on its own site; host mode has no trusted server (docs/GAME_TIME_SCRAPLINE.md).
  scrapline: "FREE",
  // Rfun Studio: a separate product with its own credits.
  rfun: "FREE",
};

export function contentPolicy(product: { slug: string; launchMode: string; type: string }, env: Env = process.env): ContentPolicy {
  const meterable = product.type === "game" && (product.launchMode === "frame" || product.launchMode === "embed");
  const override = (env.GAME_TIME_POLICY ?? "")
    .split(",")
    .map((x) => x.trim().split(":"))
    .find(([slug]) => slug === product.slug)?.[1];
  const wanted = (["FREE", "METERED", "DISABLED"] as const).find((p) => p === override) ?? CONTENT_POLICY[product.slug] ?? (meterable ? "METERED" : "FREE");
  if (wanted === "METERED" && !meterable) return "DISABLED";
  return wanted;
}

export function grantSecret(env: Env = process.env): string | null {
  const s = env.GAME_GRANT_SECRET;
  return s && s.length >= 32 ? s : null;
}

export function flag(name: "GAME_TIME_PARTNER_CREDITS" | "GAME_TIME_PURCHASES" | "GAME_TIME_PROMOTIONS" | "GAME_TIME_LOYALTY", env: Env = process.env): boolean {
  return env[name] === "1";
}

export function partnerTopUpUrl(env: Env = process.env): string | null {
  const raw = env.GAME_TIME_PARTNER_TOPUP_URL?.trim();
  if (!raw || !flag("GAME_TIME_PARTNER_CREDITS", env)) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}
