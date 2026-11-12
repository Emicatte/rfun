import type { Product } from "@/server/catalog/service";
import { TYPE_LABEL } from "./Badges";
import type { FeaturedItem } from "./FeaturedHero";

export function kindLabel(p: Product, categoryNames: Map<string, string>): string {
  const cats = p.categories.map((c) => categoryNames.get(c) ?? c);
  return [TYPE_LABEL[p.type], ...cats].join(" · ");
}

export function verbFor(p: Product): string {
  return p.type === "ai-tool" ? "Open" : "Play";
}

export function mediaLabel(p: Product): string {
  return p.previewVideo?.caption ?? p.cover?.caption ?? p.thumbnail.caption ?? p.mediaNote ?? "";
}

export function toFeatured(p: Product, categoryNames: Map<string, string>): FeaturedItem {
  const image = p.cover ?? p.thumbnail;
  return {
    slug: p.slug,
    name: p.name,
    kind: kindLabel(p, categoryNames),
    headline: p.featuredHeadline || p.name,
    blurb: p.featuredBlurb || p.tagline,
    image: { src: image.src, alt: image.alt },
    video: p.previewVideo ? { src: p.previewVideo.src, poster: p.previewVideo.poster } : null,
    mediaLabel: mediaLabel(p),
    devices: p.supportedDevices,
    status: p.status,
    verb: verbFor(p),
  };
}

export function formatDate(d: string | Date | null): string {
  if (!d) return "Date not set";
  const date = typeof d === "string" ? new Date(`${d}T00:00:00Z`) : d;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}
