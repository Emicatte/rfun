import { z } from "zod";
import { getDb } from "@/server/db";
import { json, problem } from "@/server/http";
import { gameTimeProblem, guard, sweepSoon } from "@/server/game-time/request";
import { sessionAction } from "@/server/game-time/sessions";

export const dynamic = "force-dynamic";

const params = z.object({ id: z.string().uuid(), action: z.enum(["ready", "heartbeat", "pause", "resume", "end"]) });

/**
 * ready | heartbeat | pause | resume | end. The body is ignored: elapsed time is measured on the
 * server clock between calls, so nothing the browser sends can change what is charged.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; action: string }> }) {
  const g = await guard(req, "action", 120);
  if ("error" in g) return g.error;
  sweepSoon();
  const p = params.safeParse(await ctx.params);
  if (!p.success) return problem(404, "not_found", "Not found");
  try {
    const started = Date.now();
    const session = await sessionAction(await getDb(), g.user.id, p.data.id, p.data.action);
    const ms = Date.now() - started;
    if (ms > 1000) console.warn(JSON.stringify({ level: "warn", msg: "game_time_slow", action: p.data.action, ms }));
    // A heartbeat that arrived after its lease had run out: the session was closed as expired.
    if (p.data.action === "heartbeat" && session.status === "expired" && session.endReason === "heartbeat_timeout") {
      console.info(JSON.stringify({ level: "info", msg: "game_time_heartbeat_expired", session: session.id }));
    }
    return json({ session });
  } catch (err) {
    return gameTimeProblem(err);
  }
}
