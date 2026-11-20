import { BRAND } from "@/lib/brand";
import type { Category, Product } from "@/server/catalog/service";
import type { Locale } from "./config";
import { CATALOG_AR } from "./catalog/ar";
import { CATALOG_DE } from "./catalog/de";
import { CATALOG_ES } from "./catalog/es";
import { CATALOG_FR } from "./catalog/fr";
import { CATALOG_IT } from "./catalog/it";
import { CATALOG_PT } from "./catalog/pt";
import { CATALOG_RU } from "./catalog/ru";
import { CATALOG_TR } from "./catalog/tr";

/**
 * Translations of the catalog's texts. The catalog itself (seed or admin) is written in English;
 * a language overlays what it has translated and the rest stays English, so a title added later
 * in the admin shows in English until its translation is written here.
 *
 * `phrases` translates short texts that recur across titles (captions, media notes, "1 player"),
 * keyed by the exact English text. `products` holds each title's own texts, by slug; lists
 * (highlights, controls) are used only when they have as many entries as the English ones.
 * Image descriptions (alt) stay in English for now. Translations may use {brand}.
 */
export type ProductText = {
  tagline?: string;
  description?: string;
  highlights?: string[];
  controls?: { input: string; action: string }[];
  players?: string;
  accountNote?: string;
  contentNotes?: string;
  featuredHeadline?: string;
  featuredBlurb?: string;
};
export type CatalogText = {
  categories: Record<string, { name: string; description: string }>;
  phrases: Record<string, string>;
  products: Record<string, ProductText>;
};

const CATALOGS: Partial<Record<Locale, CatalogText>> = {
  it: CATALOG_IT,
  es: CATALOG_ES,
  pt: CATALOG_PT,
  tr: CATALOG_TR,
  ru: CATALOG_RU,
  de: CATALOG_DE,
  fr: CATALOG_FR,
  ar: CATALOG_AR,
};

export function catalogText(locale: Locale): CatalogText | null {
  return CATALOGS[locale] ?? null;
}

/** A recurring English text in the language, or the English text itself. */
export function phrase(locale: Locale, english: string): string;
export function phrase(locale: Locale, english: string | null): string | null;
export function phrase(locale: Locale, english: string | null): string | null {
  if (english == null) return english;
  return withBrand(catalogText(locale)?.phrases[english] ?? english);
}

const withBrand = (s: string) => s.replace(/\{brand\}/g, BRAND.name);

function sameLength<T>(tr: T[] | undefined, en: T[]): T[] | undefined {
  return tr && tr.length === en.length ? tr : undefined;
}

export function localizeProduct(p: Product, locale: Locale): Product {
  const c = catalogText(locale);
  if (!c) return p;
  const t = c.products[p.slug] ?? {};
  const ph = (s: string | null | undefined) => (s == null ? s : withBrand(c.phrases[s] ?? s));
  const own = (s: string | undefined) => (s == null ? s : withBrand(s));
  const media = <M extends { caption?: string }>(m: M): M => (m.caption ? { ...m, caption: ph(m.caption)! } : m);
  return {
    ...p,
    tagline: own(t.tagline) ?? p.tagline,
    description: own(t.description) ?? p.description,
    highlights: sameLength(t.highlights, p.highlights) ?? p.highlights.map((h) => ph(h)!),
    controls: sameLength(t.controls, p.controls) ?? p.controls,
    players: own(t.players) ?? ph(p.players) ?? null,
    accountNote: own(t.accountNote) ?? ph(p.accountNote) ?? null,
    contentNotes: own(t.contentNotes) ?? ph(p.contentNotes) ?? null,
    featuredHeadline: own(t.featuredHeadline) ?? p.featuredHeadline,
    featuredBlurb: own(t.featuredBlurb) ?? p.featuredBlurb,
    developer: ph(p.developer) ?? null,
    mediaNote: ph(p.mediaNote) ?? null,
    thumbnail: media(p.thumbnail),
    cover: p.cover ? media(p.cover) : p.cover,
    screenshots: p.screenshots.map(media),
    previewVideo: p.previewVideo ? media(p.previewVideo) : p.previewVideo,
  };
}

export function localizeProducts(ps: Product[], locale: Locale): Product[] {
  return locale === "en" ? ps : ps.map((p) => localizeProduct(p, locale));
}

export function localizeCategory<C extends Pick<Category, "slug" | "name" | "description">>(cat: C, locale: Locale): C {
  const t = catalogText(locale)?.categories[cat.slug];
  return t ? { ...cat, name: t.name, description: t.description } : cat;
}
