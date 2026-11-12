import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { DeviceList, StatusBadge } from "@/components/Badges";
import { kindLabel } from "@/components/product-view";
import { listCategoriesWithCounts, listProducts } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { CatalogSearch } from "./CatalogSearch";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Games and tools" };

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

  return (
    <div className="shell pt-12 md:pt-16">
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-semibold text-mute">Catalog</p>
          <h1 className="mt-2 text-[clamp(2.4rem,5vw,4.2rem)] font-extrabold">{activeCategory ? activeCategory.name : "Everything you can play and make"}</h1>
          {activeCategory && <p className="mt-3 text-mute">{activeCategory.description}</p>}
        </div>
        <CatalogSearch initial={q} />
      </header>

      <nav aria-label="Filters" className="mt-8 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2" aria-label="Category">
          <Link href={href({ category: undefined })} className="chip" aria-current={!activeCategory}>
            All
          </Link>
          {categories.map((c) => (
            <Link key={c.slug} href={href({ category: c.slug })} className="chip" aria-current={activeCategory?.slug === c.slug}>
              {c.name} <span className="opacity-60">{c.count}</span>
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-1 text-mute">Show</span>
          <Link href={href({ type: undefined })} className="chip" aria-current={!type}>
            All types
          </Link>
          <Link href={href({ type: "game" })} className="chip" aria-current={type === "game"}>
            Games
          </Link>
          <Link href={href({ type: "ai-tool" })} className="chip" aria-current={type === "ai-tool"}>
            Creative tools
          </Link>
          <span className="mx-2 h-5 w-px bg-white/15 max-sm:hidden" aria-hidden="true" />
          <Link href={href({ device: device === "mobile" ? undefined : "mobile" })} className="chip" aria-pressed={device === "mobile"}>
            Plays on phones
          </Link>
        </div>
      </nav>

      <p className="meta mt-8" aria-live="polite">
        {products.length} {products.length === 1 ? "result" : "results"}
        {q ? ` for “${q}”` : ""}
        {filtered && (
          <>
            {" · "}
            <Link href="/games" className="underline underline-offset-4 hover:text-paper">
              Clear filters
            </Link>
          </>
        )}
      </p>

      {products.length === 0 ? (
        <div className="mt-6 rounded-[var(--radius-tile)] border border-dashed border-white/15 px-6 py-16 text-center">
          <p className="font-[family-name:var(--font-display)] text-2xl font-bold">Nothing matches that.</p>
          <p className="mt-3 text-mute">Try a shorter search or another category.</p>
          <Link href="/games" className="btn btn-ghost mt-6">
            Show everything
          </Link>
        </div>
      ) : (
        <ul className="mt-6 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3" data-testid="catalog-grid">
          {products.map((p) => (
            <li key={p.slug}>
              <Link href={`/games/${p.slug}`} className="group block" data-testid={`card-${p.slug}`}>
                <span className="relative block aspect-[16/10] overflow-hidden rounded-[var(--radius-tile)] bg-ink-2">
                  <Image src={p.thumbnail.src} alt={p.thumbnail.alt} fill sizes="(min-width:1024px) 30vw, (min-width:640px) 45vw, 100vw" className="tile-media object-cover" />
                  {p.previewVideo && <span className="media-label absolute bottom-3 left-3">Preview on the title page</span>}
                </span>
                <span className="mt-4 flex items-center justify-between gap-3">
                  <span className="font-[family-name:var(--font-display)] text-xl font-bold group-hover:text-volt">{p.name}</span>
                  <StatusBadge status={p.status} />
                </span>
                <span className="mt-1 block text-sm text-mute">{kindLabel(p, names)}</span>
                <span className="mt-2 line-clamp-2 block text-paper/80">{p.tagline}</span>
                <span className="mt-3 flex items-center gap-4 text-xs text-mute">
                  <DeviceList devices={p.supportedDevices} compact />
                  {p.players && <span>{p.players}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
