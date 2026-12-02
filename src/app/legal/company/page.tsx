import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { COMPANY } from "@/content/company";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.company };
}

export default async function CompanyPage() {
  const { d, t } = await getI18n();
  const rows: [string, string][] = [
    [d.legal.companyLegalName, COMPANY.legalName],
    [d.legal.companyRegistration, COMPANY.registration],
    [d.legal.companyOffice, COMPANY.registeredOffice],
  ];
  return (
    <Prose kicker={d.legal.kicker} title={d.legal.companyTitle}>
      <p>{t(d.legal.companyIntro)}</p>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="font-medium">{label}</dt>
            <dd lang="es">{value}</dd>
          </div>
        ))}
      </dl>
      <p>{d.legal.companyBody}</p>
    </Prose>
  );
}
