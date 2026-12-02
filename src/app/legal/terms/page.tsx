import type { Metadata } from "next";
import { LegalDocument } from "@/components/LegalDocument";
import { Prose } from "@/components/Prose";
import { legalDoc } from "@/content/legal";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.terms };
}

/** The Rfun Terms of Service (src/content/legal), shared with Rfun Studio. */
export default async function TermsPage() {
  const { d, locale } = await getI18n();
  const { doc, lang, translated } = legalDoc("terms", locale);
  return (
    <Prose kicker={d.legal.kicker} title={translated ? doc.title : d.legal.termsTitle}>
      {!translated && <p className="notice border border-line bg-surface text-ink-2">{d.legal.languageNote}</p>}
      <LegalDocument doc={doc} lang={lang} />
    </Prose>
  );
}
