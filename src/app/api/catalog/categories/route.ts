import { listCategoriesWithCounts } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await listCategoriesWithCounts(await getDb());
  return json(
    { categories: rows.map((c) => ({ slug: c.slug, name: c.name, description: c.description, count: c.count })) },
    { headers: { "cache-control": "public, max-age=60" } },
  );
}
