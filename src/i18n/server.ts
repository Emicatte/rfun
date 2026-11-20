import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { BRAND } from "@/lib/brand";
import { DEFAULT_LOCALE, dirOf, isLocale, type Locale, LOCALE_COOKIE, matchAcceptLanguage } from "./config";
import { DICTIONARIES, type Dict } from "./dictionaries";
import { fmt, formatDate, plur, type Plural } from "./format";

/**
 * The language of this request: the one the person chose (cookie, set from the language menu
 * through ?lang= in proxy.ts), else the browser's Accept-Language, else English.
 */
export const getLocale = cache(async (): Promise<Locale> => {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return matchAcceptLanguage((await headers()).get("accept-language")) ?? DEFAULT_LOCALE;
});

export type I18n = {
  locale: Locale;
  dir: "ltr" | "rtl";
  d: Dict;
  /** fmt() with {brand} always available. */
  t: (template: string, vars?: Record<string, string | number>) => string;
  n: (forms: Plural, count: number, vars?: Record<string, string | number>) => string;
  date: (d: string | Date) => string;
};

export const getI18n = cache(async (): Promise<I18n> => {
  const locale = await getLocale();
  return i18nFor(locale);
});

export function i18nFor(locale: Locale): I18n {
  return {
    locale,
    dir: dirOf(locale),
    d: DICTIONARIES[locale],
    t: (template, vars) => fmt(template, { brand: BRAND.name, ...vars }),
    n: (forms, count, vars) => plur(locale, forms, count, { brand: BRAND.name, ...vars }),
    date: (d) => formatDate(d, locale),
  };
}
