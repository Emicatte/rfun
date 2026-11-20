"use client";

import { createContext, useContext, useMemo } from "react";
import { BRAND } from "@/lib/brand";
import type { Locale } from "./config";
import type { Dict } from "./dict/en";
import { fmt, formatMoney, plur, type Plural } from "./format";

type ClientI18n = {
  locale: Locale;
  d: Dict;
  t: (template: string, vars?: Record<string, string | number>) => string;
  n: (forms: Plural, count: number, vars?: Record<string, string | number>) => string;
  money: (amountMinor: number, currency: string) => string;
};

const Ctx = createContext<ClientI18n | null>(null);

/** Gives client components the request's language and its dictionary (set in the root layout). */
export function I18nProvider({ locale, dict, children }: { locale: Locale; dict: Dict; children: React.ReactNode }) {
  const value = useMemo<ClientI18n>(
    () => ({
      locale,
      d: dict,
      t: (template, vars) => fmt(template, { brand: BRAND.name, ...vars }),
      n: (forms, count, vars) => plur(locale, forms, count, { brand: BRAND.name, ...vars }),
      money: (amountMinor, currency) => formatMoney(amountMinor, currency, locale),
    }),
    [locale, dict],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): ClientI18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
