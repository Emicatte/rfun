/**
 * Legal documents as data, so the portal and Rfun Studio show the same text. A block is a
 * paragraph or a bulleted list; e-mail addresses and https:// links in the text become links.
 */
export type LegalBlock = string | { list: string[] };

export type LegalSection = { title: string; body: LegalBlock[] };

export type LegalDoc = {
  title: string;
  /** Shown under the title, e.g. "Effective 2 December 2026". */
  effective: string;
  intro: LegalBlock[];
  sections: LegalSection[];
};

/** Version of the Terms; Rfun Studio records it when an account accepts them. */
export const TERMS_VERSION = "2026-12-03";
export const TERMS_EFFECTIVE_DATE = "2026-12-03";
export const PRIVACY_EFFECTIVE_DATE = "2026-12-02";
