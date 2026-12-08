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
/** The only other lease that may be tried, for the staging comparison (docs/GAME_TIME_CONFIG.md). */
export const STAGING_LEASE_SECONDS = 12;

/**
 * The lease in use: LEASE_SECONDS, except on a staging (Vercel preview) or local deployment that
 * sets GAME_TIME_LEASE_SECONDS=12 to compare the two. Production always uses LEASE_SECONDS.
 */
export function leaseSeconds(env: Env = process.env): number {
  const staging = env.VERCEL_ENV === "preview" || (env.NODE_ENV !== "production" && env.VERCEL_ENV !== "production");
  return staging && env.GAME_TIME_LEASE_SECONDS === String(STAGING_LEASE_SECONDS) ? STAGING_LEASE_SECONDS : LEASE_SECONDS;
}
/** A game that never reports ready is closed after this (loading is never charged). */
export const LOAD_TIMEOUT_SECONDS = 300;
/** A paused session is closed after this (nothing is held while paused). */
export const PAUSE_TIMEOUT_SECONDS = 1800;

/**
 * Nobody playing: a game left open with no input (tap, click, key, mouse) for this long is paused
 * by the portal, so an unattended game does not use up the player's time. It is the most that can
 * be charged for time nobody played while the page stays open. GAME_TIME_IDLE_SECONDS overrides it
 * (whole seconds, 10–600; tests use a short value).
 */
export const IDLE_PAUSE_SECONDS = 60;
export function idlePauseSeconds(env: Env = process.env): number {
  const n = Number(env.GAME_TIME_IDLE_SECONDS);
  return Number.isInteger(n) && n >= 10 && n <= 600 ? n : IDLE_PAUSE_SECONDS;
}
// The other automatic pauses are in the browser (src/app/arcade/[slug]/useGameSession.ts): a hidden
// tab at once, a window in the background after a few seconds.
/** Play grants only need to outlive the download of the engine file. */
export const GRANT_TTL_SECONDS = 300;

export const OPT_IN_COOKIE = "rworld_game_time";

export type GameTimeMode = "off" | "on" | "opt-in" | "invalid";

/** Values that switch game time off explicitly (unset counts too): today's behaviour, games free. */
const OFF_VALUES = new Set(["", "off", "false", "0"]);

/**
 * GAME_TIME as written. Anything that is neither clearly off nor a valid "on" is "invalid", and an
 * invalid setting fails closed: metered titles become unavailable, never free (a typo such as
 * GAME_TIME=true, or opt-in in production, must not open every metered game).
 */
export function gameTimeMode(env: Env = process.env): GameTimeMode {
  const v = env.GAME_TIME?.trim().toLowerCase() ?? "";
  if (OFF_VALUES.has(v)) return "off";
  if (v === "on") return "on";
  if (v === "opt-in" && env.NODE_ENV !== "production") return "opt-in";
  return "invalid";
}

/**
 * Game time for one request: "off" (today's behaviour), "on" (metered titles need a session) or
 * "unavailable" (game time was asked for but cannot run: metered titles are closed, everything
 * else works). `cookie` is the value of OPT_IN_COOKIE, if any.
 */
export type GameTimeState = "off" | "on" | "unavailable";

export function gameTimeState(cookie: string | undefined, env: Env = process.env): GameTimeState {
  const mode = gameTimeMode(env);
  if (mode === "invalid") return "unavailable";
  if (mode === "opt-in") return cookie === "1" ? "on" : "off";
  return mode;
}

/** Whether this request is metered (state "on"). */
export function gameTimeEnabled(cookie: string | undefined, env: Env = process.env): boolean {
  return gameTimeState(cookie, env) === "on";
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

/**
 * What production needs for the accounting to be real: PostgreSQL (not the per-instance in-memory
 * showcase), sign-in, and the secret that signs play grants. Returns the names of what is missing,
 * never values. With any gap, GAME_TIME=on makes game time "unavailable" (closed), not off (free).
 */
export function productionGaps(env: Env = process.env): string[] {
  if (env.NODE_ENV !== "production") return [];
  const gaps: string[] = [];
  if (!env.DATABASE_URL) gaps.push("DATABASE_URL");
  // The same three variables as oidcSettings() (auth/oidc.ts), read here so that src/proxy.ts does not
  // load the OpenID client.
  if (!env.OIDC_ISSUER || !env.OIDC_CLIENT_ID || !env.OIDC_CLIENT_SECRET) gaps.push("OIDC_ISSUER/OIDC_CLIENT_ID/OIDC_CLIENT_SECRET");
  if (!grantSecret(env)) gaps.push("GAME_GRANT_SECRET");
  return gaps;
}

/**
 * GAME_TIME_WELCOME_SECONDS: a one-time free amount of game time for each account whose e-mail the
 * identity provider has verified (a temporary test option, decided on 2026-12-06; unset = off).
 * Whole seconds, 1 to 3600; anything else is off. Removing the variable stops new welcome credits;
 * the ones already given stay in the ledger like any other movement.
 */
export function welcomeSeconds(env: Env = process.env): number {
  const raw = env.GAME_TIME_WELCOME_SECONDS?.trim() ?? "";
  if (!/^[0-9]+$/.test(raw)) return 0;
  const n = Number(raw);
  return n >= 1 && n <= 3600 ? n : 0;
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
