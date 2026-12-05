import "server-only";
import { cookies } from "next/headers";
import { currentUser } from "../auth/current";
import { json, problem, sameOrigin } from "../http";
import { rateLimit, tooMany } from "../rate-limit";
import { gameTimeEnabled, OPT_IN_COOKIE } from "./config";
import { isBusy } from "./ledger";
import { GameTimeError } from "./sessions";

/** Whether game time is metered for this request (server components and route handlers). */
export async function gameTimeOn(): Promise<boolean> {
  return gameTimeEnabled((await cookies()).get(OPT_IN_COOKIE)?.value);
}

/**
 * Guard for the browser-facing game time API: feature on, same-origin (CSRF), signed in, rate
 * limited per user. The user always comes from the session cookie, never from the request body.
 */
export async function guard(req: Request, bucket: string, limit: number) {
  if (!(await gameTimeOn())) return { error: problem(404, "not_found", "Not found") } as const;
  if (req.method !== "GET" && !sameOrigin(req)) return { error: problem(403, "bad_origin", "Cross-origin request refused") } as const;
  const user = await currentUser();
  if (!user) return { error: problem(401, "unauthenticated", "Sign in to play") } as const;
  const rl = await rateLimit(`gt:${bucket}:${user.id}`, limit, 60);
  if (!rl.ok) return { error: tooMany(rl.resetSeconds) } as const;
  return { user } as const;
}

export function gameTimeProblem(err: unknown): Response {
  // Database busy (lock wait or statement timeout): the browser retries; nothing was changed.
  if (isBusy(err)) return json({ error: { code: "busy", message: "Try again in a moment" } }, { status: 503, headers: { "Retry-After": "2" } });
  if (err instanceof GameTimeError) {
    if (err.code === "no_time") return problem(402, "no_time", "No game time remaining");
    if (err.code === "session_active") return problem(409, "session_active", "Another game session is open", { session: err.session ?? null });
    return problem(404, "not_found", "Session not found");
  }
  throw err;
}
