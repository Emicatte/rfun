import { INTL_TAG, type Locale } from "./config";

/** Plural forms of one message; `other` is required, the rest as the language needs (CLDR). */
export type Plural = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };
export const plural = (forms: Plural): Plural => forms;

/** Replaces {name} placeholders. Unknown placeholders stay visible, so a mistake shows. */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** The right plural form for n, with {n} filled in. */
export function plur(locale: Locale, forms: Plural, n: number, vars: Record<string, string | number> = {}): string {
  const cat = new Intl.PluralRules(INTL_TAG[locale]).select(n) as keyof Plural;
  return fmt(forms[cat] ?? forms.other, { n: new Intl.NumberFormat(INTL_TAG[locale]).format(n), ...vars });
}

export function formatDate(d: string | Date, locale: Locale): string {
  const date = typeof d === "string" ? new Date(`${d}T00:00:00Z`) : d;
  return new Intl.DateTimeFormat(INTL_TAG[locale], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

export function formatMoney(amountMinor: number, currency: string, locale: Locale): string {
  return new Intl.NumberFormat(INTL_TAG[locale], { style: "currency", currency }).format(amountMinor / 100);
}

/** "A, B and C" in the language's own way. */
export function formatList(items: string[], locale: Locale): string {
  return new Intl.ListFormat(INTL_TAG[locale], { style: "short", type: "conjunction" }).format(items);
}
