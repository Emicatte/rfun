"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DeviceList, StatusBadge } from "./Badges";
import { HoverVideo } from "./HoverVideo";
import { IconArrow } from "./icons";
import { PlayButton } from "./PlayButton";

export type FeaturedItem = {
  slug: string;
  name: string;
  kind: string;
  headline: string;
  blurb: string;
  image: { src: string; alt: string };
  video: { src: string; poster: string } | null;
  mediaLabel: string;
  devices: string[];
  status: "active" | "coming_soon" | "disabled";
  verb: string;
};

/**
 * First viewport: one real experience at full bleed, the others one click away. No auto-advance:
 * the visitor chooses (arrow keys work on the list), and only the active clip ever plays.
 */
export function FeaturedHero({ items }: { items: FeaturedItem[] }) {
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const item = items[active]!;

  const onKey = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
      const next = (active + dir + items.length) % items.length;
      setActive(next);
      listRef.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
    },
    [active, items.length],
  );

  useEffect(() => {
    // Warm the next poster so switching feels instant.
    const next = items[(active + 1) % items.length];
    if (next) {
      const img = new window.Image();
      img.src = next.image.src;
    }
  }, [active, items]);

  return (
    <section aria-label="Featured" className="relative isolate overflow-hidden bg-ink-0">
      <div className="relative h-[min(86svh,860px)] min-h-[560px] w-full">
        {items.map((it, i) => (
          <div
            key={it.slug}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${i === active ? "opacity-100" : "pointer-events-none opacity-0"}`}
            aria-hidden={i !== active}
            id={`featured-panel-${it.slug}`}
            role="tabpanel"
          >
            <Image src={it.image.src} alt={it.image.alt} fill priority={i === 0} sizes="100vw" quality={80} className="object-cover" />
            {it.video && i === active && (
              <HoverVideo src={it.video.src} poster={it.video.poster} alt={it.image.alt} autoPlay className="absolute inset-0 size-full object-cover" />
            )}
          </div>
        ))}
        <div className="scrim-b absolute inset-0" aria-hidden="true" />
        <div className="scrim-l absolute inset-0 max-md:hidden" aria-hidden="true" />

        <div className="shell relative flex h-full flex-col justify-end pb-10 md:pb-16">
          <div key={item.slug} className="max-w-[46rem] animate-rise">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-mute">
              <StatusBadge status={item.status} />
              <span>{item.kind}</span>
              <DeviceList devices={item.devices} compact />
            </div>
            <h1 className="mt-4 text-[clamp(2.6rem,6.2vw,5.6rem)] font-extrabold">{item.headline}</h1>
            <p className="mt-5 max-w-[36rem] text-[1.08rem] leading-relaxed text-paper/85 md:text-lg">{item.blurb}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PlayButton slug={item.slug} name={item.name} status={item.status} devices={item.devices} verb={item.verb} />
              <Link href="/games" className="btn btn-ghost">
                Explore games
              </Link>
              <Link href="/rfun" className="btn btn-quiet">
                Discover Rfun <IconArrow size={16} />
              </Link>
            </div>
          </div>
        </div>

        <p className="media-label absolute bottom-4 right-4 max-w-[19rem] text-right max-md:hidden">{item.mediaLabel}</p>
      </div>

      {/* Selector: a vertical list over the media on large screens, a row under it on small ones. */}
      <div
        ref={listRef}
        role="tablist"
        aria-label="Featured titles"
        aria-orientation="vertical"
        onKeyDown={onKey}
        className="shell grid grid-cols-3 gap-2 py-4 lg:absolute lg:right-0 lg:top-1/2 lg:w-[22rem] lg:-translate-y-1/2 lg:grid-cols-1 lg:gap-3 lg:px-8 lg:py-0 lg:[max-width:none]"
      >
        {items.map((it, i) => (
          <button
            key={it.slug}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls={`featured-panel-${it.slug}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={`group flex items-center gap-3 rounded-2xl border p-2 text-left transition-all lg:p-2.5 ${
              i === active ? "border-white/35 bg-ink-1/85 backdrop-blur-md" : "border-white/10 bg-ink-1/50 backdrop-blur-md hover:border-white/25"
            }`}
          >
            <span className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl lg:w-28">
              <Image src={it.image.src} alt="" fill sizes="(min-width:1024px) 112px, 30vw" className="object-cover" />
            </span>
            <span className="hidden min-w-0 lg:block">
              <span className="block truncate font-semibold">{it.name}</span>
              <span className="block truncate text-sm text-mute">{it.kind}</span>
              <span
                className={`mt-2 block h-[2px] rounded transition-all duration-500 ${i === active ? "w-10 bg-volt" : "w-0 bg-transparent"}`}
                aria-hidden="true"
              />
            </span>
            <span className="sr-only lg:hidden">{it.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
