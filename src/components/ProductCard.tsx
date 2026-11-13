import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/server/catalog/service";
import { DeviceList, StatusBadge } from "./Badges";
import { HoverVideo } from "./HoverVideo";
import { categoryList, experienceLabel } from "./product-view";

/**
 * Catalog card. Artwork first, then the name, then one line of tagline; metadata stays quiet.
 * `wide` gives a featured title a horizontal layout on large screens.
 */
export function ProductCard({ p, names, wide = false, priority = false }: { p: Product; names: Map<string, string>; wide?: boolean; priority?: boolean }) {
  const cats = categoryList(p, names);
  return (
    <article
      className={`group card card-interactive relative overflow-hidden ${wide ? "lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]" : "flex w-full flex-col"}`}
      data-testid={`card-${p.slug}`}
    >
      <div className={`media rounded-none ${wide ? "aspect-[16/10] lg:aspect-auto lg:min-h-[340px]" : "aspect-[16/10]"}`}>
        <Image
          src={(wide ? (p.cover ?? p.thumbnail) : p.thumbnail).src}
          alt={p.thumbnail.alt}
          fill
          priority={priority}
          sizes={wide ? "(min-width:1024px) 58vw, 100vw" : "(min-width:1024px) 30vw, (min-width:640px) 45vw, 100vw"}
          className="media-zoom object-cover"
        />
        {wide && p.previewVideo && (
          <HoverVideo
            src={p.previewVideo.src}
            poster={p.previewVideo.poster}
            alt={p.thumbnail.alt}
            className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
          />
        )}
      </div>
      <div className={`flex flex-1 flex-col ${wide ? "p-6 lg:p-8" : "p-5"}`}>
        <p className="text-label text-ink-2">
          {experienceLabel(p)}
          {cats && <span className="font-normal"> · {cats}</span>}
        </p>
        <h3 className={`mt-1.5 ${wide ? "text-h2" : "text-h3"}`}>
          <Link href={`/games/${p.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-focus-within:underline group-focus-within:decoration-accent group-focus-within:underline-offset-4">
            {p.name}
          </Link>
        </h3>
        <p className={`mt-2 text-ink-2 ${wide ? "text-body-lg" : "line-clamp-2 text-body-sm"}`}>{p.tagline}</p>
        {wide && p.highlights.length > 0 && (
          <ul className="mt-5 space-y-2 text-body-sm text-ink">
            {p.highlights.slice(0, 3).map((h) => (
              <li key={h} className="flex gap-2.5">
                <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                {h}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-5 text-caption text-ink-2">
          <StatusBadge status={p.status} />
          <DeviceList devices={p.supportedDevices} compact />
          {p.players && <span>{p.players}</span>}
        </div>
      </div>
    </article>
  );
}
