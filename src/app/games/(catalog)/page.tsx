import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { EmptyState } from "@/components/ui";
import { listCategoriesWithCounts, listProducts } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { CatalogSearch } from "./CatalogSearch";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Games and creative tools" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function GamesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q)?.slice(0, 80) ?? "";
  const category = one(sp.category);
  const typeRaw = one(sp.type);
  const type = typeRaw === "game" || typeRaw === "ai-tool" ? typeRaw : undefined;
  const deviceRaw = one(sp.device);
  const device = deviceRaw === "mobile" || deviceRaw === "desktop" || deviceRaw === "tablet" ? deviceRaw : undefined;

  const db = await getDb();
  const categories = await listCategoriesWithCounts(db);
  const activeCategory = categories.find((c) => c.slug === category);
  const products = await listProducts(db, { q, category: activeCategory?.slug, type, device });
  const names = new Map(categories.map((c) => [c.slug, c.name]));

  const href = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { q: q || undefined, category: activeCategory?.slug, type, device, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    const s = next.toString();
    return s ? `/games?${s}` : "/games";
  };
  const filtered = Boolean(q || activeCategory || type || device);

  // Unfiltered, the two first titles (featured order) lead in a larger row; the rest follow in a
  // grid that stays the same whether there are three titles or thirty.
  const leadCount = !filtered && products.length >= 4 ? 2 : 0;
  const lead = products.slice(0, leadCount);
  const rest = products.slice(leadCount);
  const cols = rest.length <= 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";

  const title = activeCategory ? activeCategory.name : type === "ai-tool" ? "Creative tools" : type === "game" ? "Games" : "Games and creative tools";
  const lede = activeCategory
    ? activeCategory.description
    : "Every title runs in your browser. Filter by how you want to play, or search by name.";

  return (
    <div className="page pb-[var(--section-y)] pt-10 md:pt-14">
      <header className="flex flex-col gap-6 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="eyebrow">Catalog</p>
          <h1 className="mt-3 text-h1">{title}</h1>
          <p className="mt-3 text-body-lg text-ink-2">{lede}</p>
        </div>
        <CatalogSearch initial={q} />
      </header>

      <nav aria-label="Filters" className="flex flex-col gap-3 border-b border-line py-5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          <Link href={href({ category: undefined })} className="filter" aria-current={!activeCategory}>
            All
          </Link>
          {categories.map((c) => (
            <Link key={c.slug} href={href({ category: c.slug })} className="filter" aria-current={activeCategory?.slug === c.slug}>
              {c.name} <span className="count">{c.count}</span>
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Type and device">
          <Link href={href({ type: type === "game" ? undefined : "game" })} className="filter" aria-pressed={type === "game"}>
            Games
          </Link>
          <Link href={href({ type: type === "ai-tool" ? undefined : "ai-tool" })} className="filter" aria-pressed={type === "ai-tool"}>
            Creative tools
          </Link>
          <Link href={href({ device: device === "mobile" ? undefined : "mobile" })} className="filter" aria-pressed={device === "mobile"}>
            Plays on phones
          </Link>
        </div>
      </nav>

      <p className="mt-6 text-body-sm text-ink-2" aria-live="polite">
        {products.length} {products.length === 1 ? "title" : "titles"}
        {q ? ` matching “${q}”` : ""}
        {filtered && (
          <>
            {" · "}
            <Link href="/games" className="link">
              Clear filters
            </Link>
          </>
        )}
      </p>

      {products.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Nothing matches that." body="Try a shorter search or another category." action={{ href: "/games", label: "Show everything" }} />
        </div>
      ) : (
        <div className="mt-6 grid gap-6" data-testid="catalog-grid">
          {lead.length > 0 && (
            <ul className="grid gap-6 md:grid-cols-2">
              {lead.map((p) => (
                <li key={p.slug} className="enter flex">
                  <ProductCard p={p} names={names} size="lg" priority />
                </li>
              ))}
            </ul>
          )}
          {rest.length > 0 && (
            <ul className={`grid gap-6 ${cols}`}>
              {rest.map((p) => (
                <li key={p.slug} className="flex">
                  <ProductCard p={p} names={names} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
