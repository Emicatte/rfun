import { z } from "zod";
import { getProduct } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { json, problem } from "@/server/http";
import { checkLaunch } from "@/server/launch";
import { contentPolicy, grantSecret } from "@/server/game-time/config";
import { frameGameId, signGrant, withGrant } from "@/server/game-time/grant";
import { gameTimeProblem, guard, sweepSoon } from "@/server/game-time/request";
import { GameTimeError, startSession } from "@/server/game-time/sessions";

export const dynamic = "force-dynamic";

const body = z.object({ game: z.string().regex(/^[a-z0-9-]{1,60}$/), replace: z.string().uuid().nullish() });

/**
 * Opens a game session (nothing is charged until the game reports ready) and returns where to
 * load the game from: for builds on the games host, a URL carrying a short-lived signed grant.
 */
export async function POST(req: Request) {
  const g = await guard(req, "start", 30);
  if ("error" in g) return g.error;
  sweepSoon();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return problem(400, "bad_request", "Invalid request");

  const db = await getDb();
  const product = await getProduct(db, parsed.data.game);
  if (!product || product.status !== "active" || contentPolicy(product) !== "METERED") return problem(404, "not_found", "Game not found");
  const launch = checkLaunch(product);
  if (!launch.ok || launch.mode === "redirect") return problem(502, "launch_refused", "This title cannot be launched right now.");

  try {
    const session = await startSession(db, { userId: g.user.id, game: product.slug, replace: parsed.data.replace });
    let src = launch.mode === "embed" ? launch.path : launch.url;
    const secret = grantSecret();
    if (launch.mode === "frame" && secret) {
      const gameId = frameGameId(launch.url);
      if (gameId) src = withGrant(launch.url, signGrant({ sessionId: session.id, game: gameId }, secret));
    }
    return json({ session, src }, { status: 201 });
  } catch (err) {
    // Show the other game's title, not its slug.
    if (err instanceof GameTimeError && err.code === "session_active" && err.session) {
      const other = await getProduct(db, err.session.game);
      if (other) err.session = { ...err.session, game: other.name };
    }
    return gameTimeProblem(err);
  }
}
