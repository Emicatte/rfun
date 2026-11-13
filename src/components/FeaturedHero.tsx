"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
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
  thumb: string;
  video: { src: string; poster: string } | null;
  mediaLabel: string;
  devices: string[];
  status: "active" | "coming_soon" | "disabled";
  verb: string;
  external: boolean;
};

/**
 * The featured panel: one product at a time in a contained dark "window", switched by the
 * visitor (no auto-advance). Tabs follow the WAI-ARIA pattern: arrow keys move between them.
 */
export function FeaturedPanel({ items }: { items: FeaturedItem[] }) {
  const [active, setActive] = useState(0);
  const tabsRef = useRef<HTMLDivElement>(null);
  const item = items[active]!;

  const onKey = useCallback(
    (e: React.KeyboardEvent) => {
      const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      let next: number | null = null;
      if (e.key in keys) next = (active + keys[e.key]! + items.length) % items.length;
      if (e.key === "Home") next = 0;
      if (e.key === "End") next = items.length - 1;
      if (next === null) return;
      e.preventDefault();
      setActive(next);
      tabsRef.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
    },
    [active, items.length],
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="media on-media rounded-[var(--radius-xl)] shadow-[var(--shadow-pop)]">
        <div className="relative aspect-[16/9] w-full">
          {items.map((it, i) => (
            <div
              key={it.slug}
              id={`featured-panel-${it.slug}`}
              role="tabpanel"
              aria-labelledby={`featured-tab-${it.slug}`}
              hidden={i !== active}
              className="absolute inset-0"
            >
              <Image src={it.image.src} alt={it.image.alt} fill priority={i === 0} sizes="(min-width:1024px) 58vw, 100vw" quality={80} className="object-cover" />
              {it.video && i === active && (
                <HoverVideo src={it.video.src} poster={it.video.poster} alt={it.image.alt} autoPlay className="absolute inset-0 size-full object-cover" />
              )}
            </div>
          ))}
          <p className="media-tag absolute left-3 top-3 max-w-[70%]">{item.mediaLabel}</p>
        </div>
        <div key={item.slug} className="enter grid gap-4 p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:p-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-label text-on-media-2">
                {item.kind} · {item.name}
              </span>
              <StatusBadge status={item.status} onMedia />
              <DeviceList devices={item.devices} compact onMedia />
            </div>
            <h2 className="mt-2 text-h3 text-on-media md:text-[1.6rem] md:leading-tight">{item.headline}</h2>
            <p className="mt-1.5 max-w-[46ch] text-body-sm text-on-media-2">{item.blurb}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PlayButton slug={item.slug} name={item.name} status={item.status} devices={item.devices} verb={item.verb} variant="on-media" external={item.external} />
            <Link href={`/games/${item.slug}`} className="btn btn-text text-on-media hover:text-white">
              Details <IconArrow size={16} />
            </Link>
          </div>
        </div>
      </div>

      <div ref={tabsRef} role="tablist" aria-label="Featured titles" onKeyDown={onKey} className="grid grid-cols-3 gap-2">
        {items.map((it, i) => {
          const selected = i === active;
          return (
            <button
              key={it.slug}
              id={`featured-tab-${it.slug}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`featured-panel-${it.slug}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(i)}
              className={`group flex min-h-12 items-center justify-center gap-3 rounded-[var(--radius-md)] border p-1.5 text-center sm:justify-start sm:pr-3 sm:text-left transition-[border-color,background-color,box-shadow] duration-200 ${
                selected ? "border-ink bg-surface shadow-[var(--shadow-card)]" : "border-line bg-surface/60 hover:border-line-strong hover:bg-surface"
              }`}
            >
              <span className="relative hidden aspect-[4/3] w-14 shrink-0 overflow-hidden rounded-[6px] bg-media sm:block">
                <Image src={it.thumb} alt="" fill sizes="56px" className="object-cover" />
              </span>
              <span className="min-w-0">
                <span className={`block truncate text-body-sm font-semibold ${selected ? "text-ink" : "text-ink-2 group-hover:text-ink"}`}>{it.name}</span>
                <span className="hidden truncate text-caption text-ink-2 sm:block">{it.kind}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
