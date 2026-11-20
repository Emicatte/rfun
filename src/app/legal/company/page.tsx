import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.company };
}

export default async function CompanyPage() {
  const { d, t } = await getI18n();
  return (
    <Prose kicker={d.legal.kicker} title={d.legal.companyTitle}>
      <p className="rounded-xl border notice notice-warning">{t(d.legal.companyDraft)}</p>
      <p>{d.legal.companyBody}</p>
    </Prose>
  );
}
