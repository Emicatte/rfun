import { describe, expect, it } from "vitest";
import { INTL_TAG, LOCALES, matchAcceptLanguage, isLocale, dirOf, type Locale } from "@/i18n/config";
import { DICTIONARIES } from "@/i18n/dictionaries";
import { fmt, plur, formatMoney } from "@/i18n/format";
import { catalogText, localizeProduct } from "@/i18n/catalog";
import { SEED_CATEGORIES, SEED_PRODUCTS } from "@/server/catalog/seed";
import { SHOWCASE } from "@/content/showcase";
import type { Product } from "@/server/catalog/service";

const PLURAL_KEYS = new Set(["zero", "one", "two", "few", "many", "other"]);
const isPlural = (v: unknown): v is Record<string, string> =>
  !!v && typeof v === "object" && !Array.isArray(v) && "other" in v && Object.keys(v).every((k) => PLURAL_KEYS.has(k));
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/** Every leaf of a dictionary as [path, value]; plural objects count as one leaf. */
function leaves(obj: unknown, path = ""): [string, unknown][] {
  if (typeof obj === "string" || isPlural(obj)) return [[path, obj]];
  if (Array.isArray(obj)) return obj.flatMap((v, i) => leaves(v, `${path}[${i}]`));
  if (obj && typeof obj === "object") return Object.entries(obj).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [[path, obj]];
}

describe("locale negotiation", () => {
  it("knows the nine languages", () => {
    expect([...LOCALES].sort()).toEqual(["ar", "de", "en", "es", "fr", "it", "pt", "ru", "tr"]);
    expect(isLocale("it")).toBe(true);
    expect(isLocale("xx")).toBe(false);
    expect(dirOf("ar")).toBe("rtl");
    expect(dirOf("de")).toBe("ltr");
  });

  it("picks the first supported language from Accept-Language, by quality", () => {
    expect(matchAcceptLanguage("pt-BR,pt;q=0.9,en;q=0.8")).toBe("pt");
    expect(matchAcceptLanguage("es-MX")).toBe("es");
    expect(matchAcceptLanguage("tr-TR")).toBe("tr");
    expect(matchAcceptLanguage("ja,ar;q=0.5,fr;q=0.7")).toBe("fr");
    expect(matchAcceptLanguage("ja,zh")).toBeNull();
    expect(matchAcceptLanguage("")).toBeNull();
    expect(matchAcceptLanguage(null)).toBeNull();
  });
});

describe("dictionaries", () => {
  const en = new Map(leaves(DICTIONARIES.en));

  for (const locale of LOCALES) {
    it(`${locale}: same keys, same placeholders, no empty texts, the plural forms the language needs`, () => {
      const dict = new Map(leaves(DICTIONARIES[locale]));
      expect([...dict.keys()].sort()).toEqual([...en.keys()].sort());
      const needed = new Intl.PluralRules(INTL_TAG[locale]).resolvedOptions().pluralCategories;
      for (const [path, enValue] of en) {
        const value = dict.get(path);
        if (typeof enValue === "string") {
          expect(typeof value, path).toBe("string");
          expect((value as string).trim(), path).not.toBe("");
          expect(placeholders(value as string), path).toEqual(placeholders(enValue));
        } else if (isPlural(enValue)) {
          expect(isPlural(value), path).toBe(true);
          const forms = value as Record<string, string>;
          for (const cat of needed) if (cat !== "other") expect(forms[cat] ?? forms.other, `${path}.${cat}`).toBeTruthy();
          const enVars = new Set(Object.values(enValue).flatMap(placeholders));
          for (const [form, text] of Object.entries(forms)) {
            expect(text.trim(), `${path}.${form}`).not.toBe("");
            for (const v of placeholders(text)) expect(enVars.has(v) || v === "n", `${path}.${form} {${v}}`).toBe(true);
          }
        }
      }
    });
  }

  it("formats plurals and numbers the local way", () => {
    expect(plur("ru", { one: "{n} игра", few: "{n} игры", many: "{n} игр", other: "{n} игры" }, 5)).toBe("5 игр");
    expect(plur("ru", { one: "{n} игра", few: "{n} игры", many: "{n} игр", other: "{n} игры" }, 22)).toBe("22 игры");
    expect(plur("ar", { zero: "zero", one: "one", two: "two", few: "few", many: "many", other: "other" }, 2)).toBe("two");
    expect(fmt("Hi {name}, {missing}", { name: "Ana" })).toBe("Hi Ana, {missing}");
    // Arabic keeps Latin digits on this site.
    expect(formatMoney(1000, "EUR", "ar")).toMatch(/10/);
  });
});

describe("catalog translations", () => {
  const products = SEED_PRODUCTS as unknown as Product[];
  const englishTexts = new Set<string>();
  for (const p of products) {
    for (const s of [p.players, p.accountNote, p.contentNotes, p.developer, p.mediaNote, ...p.highlights]) if (s) englishTexts.add(s);
    for (const m of [p.thumbnail, p.cover, p.previewVideo, ...p.screenshots]) if (m?.caption) englishTexts.add(m.caption);
  }
  const showcaseLabels = Object.values(SHOWCASE).flatMap((s) => (s.art.label ? [s.art.label] : []));
  for (const label of showcaseLabels) englishTexts.add(label);
  const translatedLocales = LOCALES.filter((l): l is Exclude<Locale, "en"> => l !== "en");

  for (const locale of translatedLocales) {
    it(`${locale}: covers every category and title, with lists of the right length`, () => {
      const c = catalogText(locale)!;
      expect(Object.keys(c.categories).sort()).toEqual(SEED_CATEGORIES.map((x) => x.slug).sort());
      for (const p of products) {
        const t = c.products[p.slug]!;
        expect(t, p.slug).toBeTruthy();
        expect(t.tagline && t.description, p.slug).toBeTruthy();
        if (p.featured) expect(t.featuredHeadline && t.featuredBlurb, p.slug).toBeTruthy();
        expect(t.highlights?.length, `${p.slug} highlights`).toBe(p.highlights.length);
        expect(t.controls?.length ?? 0, `${p.slug} controls`).toBe(p.controls.length);
      }
    });

    it(`${locale}: every phrase matches an English text in the catalog, and the notes are all translated`, () => {
      const c = catalogText(locale)!;
      for (const key of Object.keys(c.phrases)) expect(englishTexts.has(key), `stale phrase key: ${key}`).toBe(true);
      for (const label of showcaseLabels) expect(c.phrases[label] ?? null, label).not.toBeNull();
      for (const p of products) {
        for (const s of [p.players, p.accountNote, p.contentNotes, p.developer, p.mediaNote]) {
          if (s) expect(c.phrases[s] ?? null, `${p.slug}: ${s}`).not.toBeNull();
        }
      }
    });

    it(`${locale}: a localized title has no English left in its own texts and no raw {brand}`, () => {
      for (const p of products) {
        const l = localizeProduct(p, locale);
        expect(l.tagline).not.toBe(p.tagline);
        expect(l.description).not.toBe(p.description);
        expect(JSON.stringify(l)).not.toContain("{brand}");
        // Captions left in English are map names and AI prompts, on purpose.
        for (const m of p.screenshots) if (m.caption && catalogText(locale)!.phrases[m.caption] == null) {
          expect(m.caption, `${p.slug} caption`).toMatch(/·|^(Desert Outpost|Downtown|Military Airbase|Harbor Conflict|Neon District|Endless|Quest)$/);
        }
      }
    });
  }
});
