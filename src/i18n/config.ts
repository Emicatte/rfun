/**
 * The portal's languages. English is the source and the fallback; the others are full
 * translations of the interface and of the catalog texts (src/i18n/dict, src/i18n/catalog).
 * Spanish and Portuguese are the Latin American varieties (the service's markets are Latin
 * America and Turkey). Arabic is written right to left.
 */
export const LOCALES = ["en", "it", "es", "pt", "tr", "ru", "de", "fr", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Each language in its own name, for the language menu. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  it: "Italiano",
  es: "Español",
  pt: "Português",
  tr: "Türkçe",
  ru: "Русский",
  de: "Deutsch",
  fr: "Français",
  ar: "العربية",
};

/** BCP 47 tags for dates, numbers and money (Latin digits in Arabic, as most Arabic sites do). */
export const INTL_TAG: Record<Locale, string> = {
  en: "en-GB",
  it: "it-IT",
  es: "es-419",
  pt: "pt-BR",
  tr: "tr-TR",
  ru: "ru-RU",
  de: "de-DE",
  fr: "fr-FR",
  ar: "ar-u-nu-latn",
};

/** The value of <html lang>. */
export const HTML_LANG: Record<Locale, string> = { en: "en", it: "it", es: "es-419", pt: "pt-BR", tr: "tr", ru: "ru", de: "de", fr: "fr", ar: "ar" };

export const RTL_LOCALES: ReadonlySet<Locale> = new Set<Locale>(["ar"]);
export const dirOf = (l: Locale): "rtl" | "ltr" => (RTL_LOCALES.has(l) ? "rtl" : "ltr");

/** Cookie holding the language a person chose; a year, readable by the server only. */
export const LOCALE_COOKIE = "lang";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
/** Query parameter that sets the language (the language menu links use it): ?lang=it */
export const LOCALE_PARAM = "lang";

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Best supported language for an Accept-Language header ("pt-BR,pt;q=0.9,en;q=0.8" → "pt"). */
export function matchAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, i) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((s) => s.trim()).find((s) => s.startsWith("q="));
      const weight = q ? Number.parseFloat(q.slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((x) => x.tag && x.tag !== "*" && x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i);
  for (const { tag } of ranked) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return null;
}
