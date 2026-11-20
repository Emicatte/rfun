import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.terms };
}

export default async function TermsPage() {
  const { d, t } = await getI18n();
  return (
    <Prose kicker={d.legal.kicker} title={d.legal.termsTitle}>
      <p className="rounded-xl border notice notice-warning">{t(d.legal.termsDraft)}</p>
    </Prose>
  );
}
