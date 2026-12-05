import { NextResponse } from "next/server";
import { getProduct } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { appOrigin, problem } from "@/server/http";
import { contentPolicy } from "@/server/game-time/config";
import { gameTimeStatus } from "@/server/game-time/request";
import { checkLaunch } from "@/server/launch";

export const dynamic = "force-dynamic";

/**
 * Every "Play" / "Open" button goes through here: the destination is read from the catalog and
 * checked against the launch policy, never taken from the query string.
 */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const product = await getProduct(await getDb(), slug);
  if (!product || product.status !== "active") {
    return NextResponse.redirect(new URL(product ? `/games/${product.slug}` : "/games", appOrigin(req)), 303);
  }
  // Game time on: a title the content policy disables is not launched (see game-time/config.ts).
  if (contentPolicy(product) === "DISABLED" && (await gameTimeStatus()) !== "off") {
    return NextResponse.redirect(new URL(`/games/${product.slug}`, appOrigin(req)), 303);
  }
  const launch = checkLaunch(product);
  if (!launch.ok) {
    console.error(JSON.stringify({ level: "error", msg: "launch_refused", product: product.slug, reason: launch.reason }));
    return problem(502, "launch_refused", "This title cannot be launched right now.");
  }
  if (launch.mode === "embed" || launch.mode === "frame") return NextResponse.redirect(new URL(`/arcade/${product.slug}`, appOrigin(req)), 303);
  return NextResponse.redirect(launch.url, 303);
}
