import Image from "next/image";
import { showcaseFor } from "@/content/showcase";
import { phrase } from "@/i18n/catalog";
import { getI18n } from "@/i18n/server";
import type { Product } from "@/server/catalog/service";

/**
 * A title's artwork framed on its own tint: portrait games stand up like a phone screen,
 * landscape art sits inset like a print. Gives every title its own colour without dark boxes.
 */
export async function ProductArt({
  p,
  className = "aspect-[5/4]",
  sizes,
  priority = false,
  inset = 84,
}: {
  p: Pick<Product, "slug" | "cover" | "thumbnail">;
  className?: string;
  sizes?: string;
  priority?: boolean;
  inset?: number;
}) {
  const s = showcaseFor(p);
  const { locale } = await getI18n();
  const portrait = s.art.width < s.art.height;
  return (
    <div className={`relative grid place-items-center overflow-hidden ${className}`} style={{ background: s.tint }}>
      <span
        className={`relative block overflow-hidden shadow-[var(--shadow-media)] transition-transform duration-[var(--dur-slow)] ease-[var(--ease-out)] group-hover:-translate-y-1.5 group-focus-within:-translate-y-1.5 ${portrait ? "rounded-[12px]" : "rounded-[var(--radius-md)]"}`}
        style={{ aspectRatio: `${s.art.width} / ${s.art.height}`, ...(portrait ? { height: `${inset}%` } : { width: `${inset}%`, maxHeight: `${inset}%` }) }}
      >
        <Image src={s.art.src} alt={s.art.alt} fill priority={priority} sizes={sizes ?? (portrait ? "260px" : "(min-width:1024px) 30vw, 80vw")} className="object-cover" />
        {s.art.label && <span className="media-tag absolute start-2 top-2">{phrase(locale, s.art.label)}</span>}
      </span>
    </div>
  );
}
