import Link from "next/link";
import type { Product } from "@/server/catalog/service";
import { DeviceList, StatusBadge } from "./Badges";
import { PlayButton } from "./PlayButton";
import { ProductArt } from "./ProductArt";
import { getI18n } from "@/i18n/server";
import { categoryList, experienceLabel, isExternal, verbFor } from "./product-view";

/**
 * Catalog card: the title's art on its own tint, what kind of thing it is, its name, one line,
 * then availability, devices and a direct Play / Open. `size="lg"` for the curated top row.
 */
export async function ProductCard({ p, names, size = "md", priority = false }: { p: Product; names: Map<string, string>; size?: "md" | "lg"; priority?: boolean }) {
  const { d } = await getI18n();
  const cats = categoryList(p, names);
  const lg = size === "lg";
  return (
    <article className="group card card-interactive relative flex w-full flex-col overflow-hidden" data-testid={`card-${p.slug}`}>
      <ProductArt p={p} className={lg ? "aspect-[16/10]" : "aspect-[5/4]"} priority={priority} inset={lg ? 80 : 84} sizes={lg ? "(min-width:1024px) 40vw, 90vw" : undefined} />
      <div className={`flex flex-1 flex-col ${lg ? "p-6" : "p-5"}`}>
        <p className="truncate text-label text-ink-2">
          {experienceLabel(p, d)}
          {cats && <span className="font-normal"> · {cats}</span>}
        </p>
        <h3 className={`mt-1 ${lg ? "text-h2" : "text-h3"}`}>
          <Link
            href={`/games/${p.slug}`}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-focus-within:underline group-focus-within:decoration-accent group-focus-within:underline-offset-4"
          >
            {p.name}
          </Link>
        </h3>
        <p className={`mt-2 text-ink-2 ${lg ? "text-body-lg" : "line-clamp-2 text-body-sm"}`}>{p.tagline}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="flex min-w-0 items-center gap-3 text-caption text-ink-2">
            <StatusBadge status={p.status} />
            <DeviceList devices={p.supportedDevices} compact />
          </span>
          <span className="relative z-10 shrink-0">
            <PlayButton slug={p.slug} name="" status={p.status} devices={p.supportedDevices} verb={verbFor(p, d)} size="sm" variant={lg ? "primary" : "soft"} external={isExternal(p)} />
          </span>
        </div>
      </div>
    </article>
  );
}
