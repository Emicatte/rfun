import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/Prose";
import { COMPANY } from "@/content/company";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.company };
}

export default async function CompanyPage() {
  const { d, t, date } = await getI18n();
  const l = d.legal;
  const rows: [string, React.ReactNode, string?][] = [
    [l.companyLegalName, COMPANY.legalName, "es"],
    [l.companyRegistration, COMPANY.registration],
    [l.companyRegistry, `${COMPANY.registry} · ${t(l.companyRegisteredOn, { date: date(COMPANY.registeredOn) })}`],
    [l.companyOffice, COMPANY.registeredOffice, "es"],
    [l.companyManager, COMPANY.manager],
    [l.companyContact, <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>],
    [l.companyProducts, t(l.companyProductList)],
  ];
  return (
    <Prose kicker={l.kicker} title={l.companyTitle}>
      <p>{t(l.companyIntro)}</p>
      <dl className="divide-y divide-line border-y border-line">
        {rows.map(([label, value, lang]) => (
          <div key={label} className="grid gap-1 py-3 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-6">
            <dt className="text-body font-medium text-ink-2">{label}</dt>
            <dd className="text-body" lang={lang}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p>{t(l.companyBody)}</p>
      <p className="flex flex-wrap gap-x-6 gap-y-2">
        <Link href="/legal/terms">{d.footer.terms}</Link>
        <Link href="/legal/privacy">{d.footer.privacy}</Link>
        <Link href="/support">{d.footer.support}</Link>
      </p>
    </Prose>
  );
}
