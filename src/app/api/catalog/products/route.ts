import { z } from "zod";
import { listProducts, toPublic } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { clientIp, json, problem } from "@/server/http";
import { rateLimit, tooMany } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

const query = z.object({
  q: z.string().max(80).optional(),
  category: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
  type: z.enum(["game", "ai-tool"]).optional(),
  device: z.enum(["desktop", "tablet", "mobile"]).optional(),
});

export async function GET(req: Request) {
  const rl = await rateLimit(`catalog:${clientIp(req)}`, 120, 60);
  if (!rl.ok) return tooMany(rl.resetSeconds);
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = query.safeParse(params);
  if (!parsed.success) return problem(400, "bad_query", "Invalid filter");
  const rows = await listProducts(await getDb(), parsed.data);
  return json({ products: rows.map(toPublic) }, { headers: { "cache-control": "public, max-age=30, stale-while-revalidate=120" } });
}
