import type { Locale } from "@/i18n/config";
import { PRIVACY_EN } from "./privacy.en";
import { PRIVACY_ES } from "./privacy.es";
import { PRIVACY_IT } from "./privacy.it";
import { TERMS_EN } from "./terms.en";
import { TERMS_ES } from "./terms.es";
import { TERMS_IT } from "./terms.it";
import type { LegalDoc } from "./types";

export type LegalKind = "terms" | "privacy";

/** Languages the Terms and the Privacy Notice are written in; the others show the English text. */
export const LEGAL_DOCS: Record<
  LegalKind,
  Partial<Record<Locale, LegalDoc>> & { en: LegalDoc }
> = {
  terms: { en: TERMS_EN, es: TERMS_ES, it: TERMS_IT },
  privacy: { en: PRIVACY_EN, es: PRIVACY_ES, it: PRIVACY_IT },
};

export function legalDoc(
  kind: LegalKind,
  locale: Locale,
): { doc: LegalDoc; lang: Locale; translated: boolean } {
  const doc = LEGAL_DOCS[kind][locale];
  return doc
    ? { doc, lang: locale, translated: true }
    : { doc: LEGAL_DOCS[kind].en, lang: "en", translated: false };
}

export { PRIVACY_EFFECTIVE_DATE, TERMS_EFFECTIVE_DATE, TERMS_VERSION } from "./types";
export type { LegalDoc, LegalBlock, LegalSection } from "./types";
