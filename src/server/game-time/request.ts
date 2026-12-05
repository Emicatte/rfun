import "server-only";
import { cookies } from "next/headers";
import { after } from "next/server";
import { getDb } from "../db";
import { currentUser } from "../auth/current";
import { json, problem, sameOrigin } from "../http";
import { rateLimit, tooMany } from "../rate-limit";
import { gameTimeState, OPT_IN_COOKIE, productionGaps, type GameTimeState } from "./config";
import { isBusy, isUnavailable } from "./ledger";
import { gamesHostPreflight } from "./preflight";
import { GameTimeError, sweepStale } from "./sessions";

const warned = new Set<string>();
/** Logs `msg` once per instance and key (the key defaults to the message; ":detail" refines it). */
function warnOnce(key: string, detail: Record<string, unknown> = {}) {
  if (warned.has(key)) return;
  warned.add(key);
  console.error(JSON.stringify({ level: "error", msg: key.split(":")[0], ...detail }));
}

/**
 * Game time for this request (server components and route handlers): "off" keeps today's
 * behaviour; "on" meters the METERED titles; "unavailable" means game time was switched on but
 * cannot run (invalid GAME_TIME, or production without database, sign-in or grant secret). It fails
 * closed: METERED titles are not playable, the rest of the portal works, and the logs say why.
 */
export async function gameTimeStatus(): Promise<GameTimeState> {
  const state = gameTimeState((await cookies()).get(OPT_IN_COOKIE)?.value);
  if (state === "unavailable") {
    warnOnce("game_time_misconfigured", { setting: "GAME_TIME" });
    return state;
  }
  if (state === "on") {
    const gaps = productionGaps();
    if (gaps.length) {
      warnOnce("game_time_misconfigured", { missing: gaps });
      return "unavailable";
    }
    // The games host must refuse engine files without this portal's grants before anything is
    // metered (preflight.ts); production only, like the checks above.
    if (process.env.NODE_ENV === "production") {
      const games = await gamesHostPreflight();
      if (!games.ok) {
        warnOnce(`game_time_misconfigured:${games.reason}`, { gamesHost: games.reason, status: games.status ?? null });
        return "unavailable";
      }
    }
  }
  return state;
}

/** Whether game time is metering this request. */
export async function gameTimeOn(): Promise<boolean> {
  return (await gameTimeStatus()) === "on";
}

/**
 * Guard for the browser-facing game time API: feature on, same-origin (CSRF), signed in, rate
 * limited per user. The user always comes from the session cookie, never from the request body.
 */
export async function guard(req: Request, bucket: string, limit: number) {
  const status = await gameTimeStatus();
  if (status === "off") return { error: problem(404, "not_found", "Not found") } as const;
  if (status === "unavailable") return { error: unavailable() } as const;
  if (req.method !== "GET" && !sameOrigin(req)) return { error: problem(403, "bad_origin", "Cross-origin request refused") } as const;
  let user: Awaited<ReturnType<typeof currentUser>>;
  try {
    user = await currentUser();
  } catch (err) {
    if (isUnavailable(err)) return { error: unavailable() } as const;
    throw err;
  }
  if (!user) return { error: problem(401, "unauthenticated", "Sign in to play") } as const;
  const rl = await rateLimit(`gt:${bucket}:${user.id}`, limit, 60);
  if (!rl.ok) return { error: tooMany(rl.resetSeconds) } as const;
  return { user } as const;
}

/** Game time cannot run right now (configuration or database): try later; nothing was charged. */
export function unavailable(): Response {
  return json({ error: { code: "unavailable", message: "Game time is temporarily unavailable" } }, { status: 503, headers: { "Retry-After": "30" } });
}

export function gameTimeProblem(err: unknown): Response {
  if (isUnavailable(err)) {
    console.error(JSON.stringify({ level: "error", msg: "game_time_database_unavailable", error: (err as Error).message }));
    return unavailable();
  }
  // Database busy (lock wait or statement timeout): the browser retries; nothing was changed.
  if (isBusy(err)) return json({ error: { code: "busy", message: "Try again in a moment" } }, { status: 503, headers: { "Retry-After": "2" } });
  if (err instanceof GameTimeError) {
    if (err.code === "no_time") return problem(402, "no_time", "No game time remaining");
    if (err.code === "session_active") return problem(409, "session_active", "Another game session is open", { session: err.session ?? null });
    return problem(404, "not_found", "Session not found");
  }
  throw err;
}

let lastSweep = 0;

/**
 * Abandoned sessions of players who never come back are closed by whoever plays next: at most once
 * a minute per server instance, after the response, up to 50 players per run. Without any game
 * time traffic nothing is reserved that anyone is waiting for; a returning player is settled on
 * their own first request anyway.
 */
export function sweepSoon(): void {
  const t = Date.now();
  if (t - lastSweep < 60_000) return;
  lastSweep = t;
  after(async () => {
    try {
      const n = await sweepStale(await getDb(), undefined, 50);
      if (n) console.info(JSON.stringify({ level: "info", msg: "game_time_swept", users: n }));
    } catch (err) {
      console.error(JSON.stringify({ level: "error", msg: "game_time_sweep_failed", error: (err as Error).message }));
    }
  });
}
