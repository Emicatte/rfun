import { grantSecret } from "./config";
import { signGrant } from "./grant";
import { gamesHostUrl } from "../launch";

/**
 * Games-host preflight: before metering anything in production, the portal checks that the games
 * host really refuses engine files without a grant and accepts the grants this portal signs (same
 * secret). Otherwise METERED games would be free from the games host, so game time stays
 * "unavailable" (closed) and the logs say why.
 *
 * It asks for a file that does not exist under a probe game id: the games host's grant check runs
 * first (403 without a grant, 503 if misconfigured) and only a request that passes it reaches the
 * missing file (404). No real build is touched and no database is involved.
 *
 *   no grant    → 403 expected (anything served means the host does not enforce grants)
 *   valid grant → 404 expected (403 means the two projects have different secrets)
 *
 * Cached per server instance: 10 minutes when it passes, 30 seconds when it fails.
 */
export const PROBE_GAME = "grant-preflight";
const PROBE_FILE = `/${PROBE_GAME}/Build/preflight.framework.js`;
const OK_TTL_MS = 10 * 60_000;
const FAIL_TTL_MS = 30_000;

export type Preflight = { ok: true } | { ok: false; reason: "unprotected" | "misconfigured" | "secret_mismatch" | "deployment_protection" | "unreachable" | "unexpected"; status?: number };

type Env = Record<string, string | undefined>;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export async function checkGamesHost(env: Env = process.env, fetchImpl: Fetch = fetch, now = new Date()): Promise<Preflight> {
  const secret = grantSecret(env);
  if (!secret) return { ok: false, reason: "misconfigured" };
  const url = `${gamesHostUrl(env)}${PROBE_FILE}`;
  // Staging only: Vercel deployment protection in front of the preview games host.
  const headers: Record<string, string> = env.GAMES_HOST_BYPASS ? { "x-vercel-protection-bypass": env.GAMES_HOST_BYPASS } : {};
  const get = (u: string) => fetchImpl(u, { method: "GET", redirect: "manual", cache: "no-store", headers, signal: AbortSignal.timeout(3000) });
  let bare: Response;
  let granted: Response;
  try {
    bare = await get(url);
    const grant = signGrant({ sessionId: "preflight", game: PROBE_GAME }, secret, now, 60);
    granted = await get(`${url}?grant=${encodeURIComponent(grant)}`);
  } catch {
    return { ok: false, reason: "unreachable" };
  }
  // Vercel Deployment Protection answers 401, or redirects (3xx) to its sign-in page.
  const shielded = (r: Response) => r.status === 401 || (r.status >= 300 && r.status < 400);
  if (shielded(bare) || shielded(granted)) return { ok: false, reason: "deployment_protection", status: shielded(bare) ? bare.status : granted.status };
  if (bare.status === 503) return { ok: false, reason: "misconfigured", status: 503 };
  if (bare.status !== 403) return { ok: false, reason: "unprotected", status: bare.status };
  if (granted.status === 403) return { ok: false, reason: "secret_mismatch", status: 403 };
  if (granted.status !== 404 && granted.status !== 200) return { ok: false, reason: "unexpected", status: granted.status };
  return { ok: true };
}

let cached: { until: number; result: Promise<Preflight> } | null = null;

/** The preflight result for this instance, checked again once its cache time is over. */
export function gamesHostPreflight(env: Env = process.env): Promise<Preflight> {
  const t = Date.now();
  if (cached && t < cached.until) return cached.result;
  const entry = { until: t + FAIL_TTL_MS, result: checkGamesHost(env) };
  cached = entry;
  void entry.result.then((r) => {
    if (r.ok) entry.until = t + OK_TTL_MS;
  });
  return entry.result;
}

/** Test helper. */
export function resetPreflight() {
  cached = null;
}
