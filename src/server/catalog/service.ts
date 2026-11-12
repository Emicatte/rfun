import { and, asc, eq, sql } from "drizzle-orm";
import { type Db, schema } from "../db";

export type Product = typeof schema.products.$inferSelect;
export type Category = typeof schema.categories.$inferSelect;

/** What the public may see: published products that are not disabled. */
const visible = and(eq(schema.products.publication, "published"), sql`${schema.products.status} <> 'disabled'`);

export type CatalogQuery = {
  q?: string;
  category?: string;
  type?: "game" | "ai-tool";
  device?: string;
};

export async function listProducts(db: Db, query: CatalogQuery = {}): Promise<Product[]> {
  const conds = [visible];
  if (query.category) conds.push(sql`${query.category} = any(${schema.products.categories})`);
  if (query.type) conds.push(eq(schema.products.type, query.type));
  if (query.device) conds.push(sql`${query.device} = any(${schema.products.supportedDevices})`);
  const q = query.q?.trim().slice(0, 80);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    conds.push(
      sql`(${schema.products.name} ilike ${like} or ${schema.products.tagline} ilike ${like} or ${schema.products.description} ilike ${like})`,
    );
  }
  return db
    .select()
    .from(schema.products)
    .where(and(...conds))
    // Live before upcoming, then featured order, then name.
    .orderBy(sql`case when ${schema.products.status} = 'active' then 0 else 1 end`, asc(schema.products.featuredRank), asc(schema.products.name));
}

export async function getProduct(db: Db, slug: string): Promise<Product | null> {
  const [row] = await db.select().from(schema.products).where(and(eq(schema.products.slug, slug), visible)).limit(1);
  return row ?? null;
}

export async function listFeatured(db: Db): Promise<Product[]> {
  return db
    .select()
    .from(schema.products)
    .where(and(visible, eq(schema.products.featured, true)))
    .orderBy(asc(schema.products.featuredRank));
}

export async function listRecentlyAdded(db: Db, limit = 6): Promise<Product[]> {
  return db
    .select()
    .from(schema.products)
    .where(and(visible, eq(schema.products.status, "active")))
    // Unknown release dates go last rather than pretending to be new.
    .orderBy(sql`${schema.products.releasedAt} desc nulls last`, sql`${schema.products.createdAt} desc`)
    .limit(limit);
}

/** Categories with at least one visible product, with counts. Empty categories are not shown. */
export async function listCategoriesWithCounts(db: Db): Promise<(Category & { count: number })[]> {
  const rows = await db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  const products = await db.select({ categories: schema.products.categories }).from(schema.products).where(visible);
  const counts = new Map<string, number>();
  for (const p of products) for (const c of p.categories) counts.set(c, (counts.get(c) ?? 0) + 1);
  return rows.map((r) => ({ ...r, count: counts.get(r.slug) ?? 0 })).filter((r) => r.count > 0);
}

export async function relatedProducts(db: Db, product: Product, limit = 3): Promise<Product[]> {
  const all = await listProducts(db);
  return all
    .filter((p) => p.slug !== product.slug)
    .map((p) => ({ p, score: p.categories.filter((c) => product.categories.includes(c)).length + (p.type === product.type ? 0.5 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

/** Public JSON shape for the catalog API: no internal fields (health URL, packages' test flags stay). */
export function toPublic(p: Product) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    type: p.type,
    category: p.categories,
    tagline: p.tagline,
    description: p.description,
    highlights: p.highlights,
    thumbnailUrl: p.thumbnail.src,
    coverUrl: p.cover?.src ?? null,
    screenshots: p.screenshots,
    previewVideo: p.previewVideo,
    mediaNote: p.mediaNote,
    controls: p.controls,
    players: p.players,
    supportedDevices: p.supportedDevices,
    status: p.status,
    launchUrl: `/play/${p.slug}`,
    launchMode: p.launchMode,
    authenticationRequired: p.authenticationRequired,
    ageRating: p.ageRating,
    contentNotes: p.contentNotes,
    developer: p.developer,
    operator: p.operator,
    supportedCountries: p.supportedCountries,
    releasedAt: p.releasedAt,
  };
}
