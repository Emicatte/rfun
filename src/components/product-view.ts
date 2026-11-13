import type { Product } from "@/server/catalog/service";
import type { FeaturedItem } from "./FeaturedHero";

/** The distinction people navigate by: a game alone, a game with others, or a tool to make things. */
export function experienceLabel(p: Pick<Product, "type" | "categories">): string {
  if (p.type === "ai-tool") return "Creative tool";
  return p.categories.includes("multiplayer") ? "Multiplayer game" : "Browser game";
}

export function categoryList(p: Product, categoryNames: Map<string, string>): string {
  return p.categories
    .filter((c) => c !== "multiplayer")
    .map((c) => categoryNames.get(c) ?? c)
    .join(" · ");
}

/** Kept for places that want type and categories on one line. */
export function kindLabel(p: Product, categoryNames: Map<string, string>): string {
  const cats = categoryList(p, categoryNames);
  return cats ? `${experienceLabel(p)} · ${cats}` : experienceLabel(p);
}

export function verbFor(p: Pick<Product, "type">): string {
  return p.type === "ai-tool" ? "Open" : "Play";
}

export function isExternal(p: Pick<Product, "launchMode">): boolean {
  return p.launchMode === "redirect";
}

export function mediaLabel(p: Product): string {
  return p.previewVideo?.caption ?? p.cover?.caption ?? p.thumbnail.caption ?? p.mediaNote ?? "";
}

export function toFeatured(p: Product): FeaturedItem {
  const image = p.cover ?? p.thumbnail;
  return {
    slug: p.slug,
    name: p.name,
    kind: experienceLabel(p),
    headline: p.featuredHeadline || p.name,
    blurb: p.featuredBlurb || p.tagline,
    image: { src: image.src, alt: image.alt },
    thumb: p.thumbnail.src,
    video: p.previewVideo ? { src: p.previewVideo.src, poster: p.previewVideo.poster } : null,
    mediaLabel: mediaLabel(p),
    devices: p.supportedDevices,
    status: p.status,
    verb: verbFor(p),
    external: isExternal(p),
  };
}

export function formatDate(d: string | Date | null): string {
  if (!d) return "Date not set";
  const date = typeof d === "string" ? new Date(`${d}T00:00:00Z`) : d;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}
