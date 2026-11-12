import { getProduct, toPublic } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { json, problem } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const product = await getProduct(await getDb(), slug);
  if (!product) return problem(404, "not_found", "No such product");
  return json({ product: toPublic(product) }, { headers: { "cache-control": "public, max-age=30, stale-while-revalidate=120" } });
}
