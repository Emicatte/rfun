import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { Linked } from "@/components/ui";
import { COMPANY } from "@/content/company";
import { getI18n } from "@/i18n/server";
import { BRAND } from "@/lib/brand";
import { oidcSettings } from "@/server/auth/oidc";
import { rechargeProviderOrNull } from "@/server/recharge/providers";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.support };
}

export default async function SupportPage() {
  const { d, t } = await getI18n();
  const s = d.support;
  const [beforeEmail, afterEmail = ""] = s.writeTo.split("{email}");
  // A dedicated support address (NEXT_PUBLIC_SUPPORT_EMAIL) when there is one, else the company's.
  const email = BRAND.supportEmail ?? COMPANY.email;
  const signIn = oidcSettings() !== null;
  const recharges = rechargeProviderOrNull() !== null;
  return (
    <Prose kicker={s.kicker} title={s.title}>
      <p>
        {beforeEmail}
        <a href={`mailto:${email}`}>{email}</a>
        {afterEmail}
      </p>

      <h2>{s.wontStart}</h2>
      <ul>
        <li>{s.wontStart1}</li>
        <li>{t(s.wontStart2)}</li>
        <li>{t(s.wontStart3)}</li>
        <li>{t(s.wontStart4)}</li>
        <li>{s.wontStart5}</li>
      </ul>

      <h2>{s.accounts}</h2>
      <ul>
        <li>{t(signIn ? s.accounts1 : s.accountsNone)}</li>
        <li>{t(s.accounts2)}</li>
        {signIn && (
          <li>
            <Linked template={t(s.accounts3)} href="/profile" label={s.accountPage} className="" />
          </li>
        )}
      </ul>

      <h2 id="recharges">{s.recharges}</h2>
      {recharges ? (
        <ul>
          <li>{s.recharges1}</li>
          <li>{s.recharges2}</li>
        </ul>
      ) : (
        <p>{t(s.rechargesNone)}</p>
      )}

      <h2 id="language">{s.language}</h2>
      <ul>
        <li>{t(s.language1)}</li>
        <li>{s.language2}</li>
      </ul>
    </Prose>
  );
}
