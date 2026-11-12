"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { IconArrow, IconClose } from "@/components/icons";

type Item = { src: string; alt: string; caption?: string; width?: number; height?: number };

export function Gallery({ items }: { items: Item[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);

  useEffect(() => {
    if (index === null) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [index]);

  const move = (d: number) => setIndex((i) => (i === null ? i : (i + d + items.length) % items.length));
  const current = index === null ? null : items[index]!;

  return (
    <>
      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        {items.map((it, i) => (
          <li key={it.src} className={i === 0 ? "col-span-2 row-span-2" : ""}>
            <button type="button" onClick={() => setIndex(i)} className="group relative block w-full overflow-hidden rounded-xl bg-ink-2 text-left">
              <span className={`relative block ${i === 0 ? "aspect-[16/10]" : "aspect-[16/10]"}`}>
                <Image src={it.src} alt={it.alt} fill sizes={i === 0 ? "(min-width:1024px) 45vw, 100vw" : "(min-width:1024px) 22vw, 50vw"} className="tile-media object-cover" />
              </span>
              {it.caption && <span className="media-label absolute bottom-2 left-2 max-w-[90%] truncate">{it.caption}</span>}
              <span className="sr-only">Open larger</span>
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        onClose={() => setIndex(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(1);
          if (e.key === "ArrowLeft") move(-1);
        }}
        className="m-auto max-h-[92vh] w-[min(92vw,1400px)] bg-transparent p-0 text-paper backdrop:bg-ink-0/90"
        aria-label="Screenshot viewer"
      >
        {current && (
          <figure className="relative">
            <Image src={current.src} alt={current.alt} width={current.width ?? 1600} height={current.height ?? 900} sizes="92vw" className="max-h-[80vh] w-full rounded-xl object-contain" />
            <figcaption className="mt-3 flex items-center justify-between gap-4 text-sm text-mute">
              <span>{current.caption ?? current.alt}</span>
              <span className="flex gap-2">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(-1)} aria-label="Previous">
                  <IconArrow size={16} className="rotate-180" />
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(1)} aria-label="Next">
                  <IconArrow size={16} />
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIndex(null)} aria-label="Close">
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
