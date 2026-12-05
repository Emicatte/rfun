import { getDb } from "@/server/db";
import { json } from "@/server/http";
import { getState } from "@/server/game-time/sessions";
import { gameTimeProblem, guard } from "@/server/game-time/request";

export const dynamic = "force-dynamic";

/** The signed-in user's balance and open session (the browser only ever reads it). */
export async function GET(req: Request) {
  const g = await guard(req, "read", 120);
  if ("error" in g) return g.error;
  try {
    return json(await getState(await getDb(), g.user.id));
  } catch (err) {
    return gameTimeProblem(err);
  }
}
