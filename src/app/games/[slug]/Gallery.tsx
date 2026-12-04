"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { IconArrow, IconClose } from "@/components/icons";
import { useI18n } from "@/i18n/client";
import { dirOf } from "@/i18n/config";

type Item = { src: string; alt: string; caption?: string; width?: number; height?: number };

export function Gallery({ items }: { items: Item[] }) {
  const { d, t, locale } = useI18n();
  const rtl = dirOf(locale) === "rtl";
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);

  useEffect(() => {
    if (index === null) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [index]);

  // Alt texts are English only; where a screenshot has no (translated) caption, other languages
  // label it by its position instead of showing the English description.
  const label = (it: Item, i: number) => it.caption ?? (locale === "en" ? it.alt : `${i + 1} / ${items.length}`);
  const move = (d: number) => setIndex((i) => (i === null ? i : (i + d + items.length) % items.length));
  const current = index === null ? null : items[index]!;
  // Phone-shaped games (portrait captures) get a row of screens at their own shape; landscape
  // and mixed sets keep the large-first grid.
  const portrait = items.every((it) => (it.height ?? 9) > (it.width ?? 16));

  return (
    <>
      {portrait ? (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 md:gap-4">
          {items.map((it, i) => (
            <li key={it.src}>
              <button type="button" onClick={() => setIndex(i)} className="group block w-full text-start" aria-label={t(d.gallery.openLarger, { label: label(it, i) })}>
                <span className="media block rounded-[12px] shadow-[var(--shadow-card)]" style={{ aspectRatio: `${it.width ?? 9} / ${it.height ?? 16}` }}>
                  <Image src={it.src} alt={it.alt} fill sizes="(min-width:1024px) 15vw, (min-width:640px) 30vw, 45vw" className="media-zoom object-cover" />
                </span>
                {it.caption && <span className="mt-2 block truncate text-caption text-ink-2 group-hover:text-ink">{it.caption}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        {items.map((it, i) => (
          <li key={it.src} className={i === 0 ? "col-span-2 row-span-2" : ""}>
            <button type="button" onClick={() => setIndex(i)} className="group media block h-full w-full rounded-[var(--radius-md)] text-start" aria-label={t(d.gallery.openLarger, { label: label(it, i) })}>
              <span className="relative block aspect-[16/10] h-full">
                <Image src={it.src} alt={it.alt} fill sizes={i === 0 ? "(min-width:1024px) 45vw, 100vw" : "(min-width:1024px) 22vw, 50vw"} className="media-zoom object-cover" />
              </span>
              {it.caption && <span className="media-tag absolute bottom-2 start-2 max-w-[90%] truncate">{it.caption}</span>}
            </button>
          </li>
        ))}
      </ul>
      )}
      <dialog
        ref={dialog}
        onClose={() => setIndex(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(rtl ? -1 : 1);
          if (e.key === "ArrowLeft") move(rtl ? 1 : -1);
        }}
        className="on-media m-auto max-h-[92vh] w-[min(92vw,1400px)] bg-transparent p-0 text-on-media"
        aria-label={d.gallery.viewer}
      >
        {current && (
          <figure className="relative">
            <Image src={current.src} alt={current.alt} width={current.width ?? 1600} height={current.height ?? 900} sizes="92vw" className="max-h-[80vh] w-full rounded-xl object-contain" />
            <figcaption className="mt-3 flex items-center justify-between gap-4 text-body-sm text-on-media-2">
              <span>{label(current, index!)}</span>
              <span className="flex gap-2">
                <button type="button" className="btn btn-on-media btn-sm" onClick={() => move(-1)} aria-label={d.gallery.previous}>
                  <IconArrow size={16} className="rotate-180" />
                </button>
                <button type="button" className="btn btn-on-media btn-sm" onClick={() => move(1)} aria-label={d.gallery.next}>
                  <IconArrow size={16} />
                </button>
                <button type="button" className="btn btn-on-media btn-sm" onClick={() => setIndex(null)} aria-label={d.gallery.close}>
                  <IconClose size={16} />
                </button>
              </span>
            </figcaption>
          </figure>
        )}
      </dialog>
    </>
  );
}
