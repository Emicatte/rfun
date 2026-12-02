import type { Metadata } from "next";
import { LegalDocument } from "@/components/LegalDocument";
import { Prose } from "@/components/Prose";
import { legalDoc } from "@/content/legal";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.privacy };
}

/**
 * The Rfun Privacy Notice (src/content/legal), shared with Rfun Studio. Keep it in step with what
 * the portal (src/proxy.ts cookies, games-host/player.js) and Rfun Studio actually collect.
 */
export default async function PrivacyPage() {
  const { d, locale } = await getI18n();
  const { doc, lang, translated } = legalDoc("privacy", locale);
  return (
    <Prose kicker={d.legal.kicker} title={translated ? doc.title : d.legal.privacyTitle}>
      {!translated && <p className="notice border border-line bg-surface text-ink-2">{d.legal.languageNote}</p>}
      <LegalDocument doc={doc} lang={lang} />
    </Prose>
  );
}
