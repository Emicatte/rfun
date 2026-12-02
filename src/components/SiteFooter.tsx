import Link from "next/link";
import { Suspense } from "react";
import { getI18n } from "@/i18n/server";
import { oidcSettings } from "@/server/auth/oidc";
import { rechargeProviderOrNull } from "@/server/recharge/providers";
import { LanguageMenu } from "./LanguageMenu";
import { Logo } from "./Logo";

export async function SiteFooter() {
  const { d } = await getI18n();
  const f = d.footer;
  const columns: { title: string; links: [string, string][] }[] = [
    {
      title: f.play,
      links: [
        ["/games", f.allTitles],
        ["/games?category=multiplayer", f.multiplayer],
        ["/games?category=arcade", f.arcade],
      ],
    },
    { title: f.create, links: [["/rfun", d.nav.studio]] },
    {
      title: f.help,
      links: [
        ["/support", f.support],
        // Only links to what this deployment has: no recharges or accounts in the showcase.
        ...(rechargeProviderOrNull() ? [["/support#recharges", f.recharges] as [string, string]] : []),
        ...(oidcSettings() ? [["/profile", f.yourAccount] as [string, string]] : []),
      ],
    },
    {
      title: f.legal,
      links: [
        ["/legal/terms", f.terms],
        ["/legal/privacy", f.privacy],
        ["/legal/company", f.company],
      ],
    },
  ];
  return (
    <footer className="border-t border-line bg-surface">
      <div className="page grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))]">
        <div className="col-span-2 max-w-xs md:col-span-1">
          <Logo />
          <p className="mt-4 text-body-sm text-ink-2">{f.tagline}</p>
          <Suspense>
            <LanguageMenu align="start" className="-ms-3 mt-4" />
          </Suspense>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-label text-ink">{col.title}</h2>
            <ul className="mt-3 space-y-1">
              {col.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="inline-flex min-h-8 items-center text-body-sm text-ink-2 transition-colors hover:text-ink">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="page">
        <div className="flex flex-col gap-1 border-t border-line py-5 text-caption text-ink-2 md:flex-row md:justify-between">
          <p>{f.companyNote}</p>
          <p>{f.ratingNote}</p>
        </div>
      </div>
    </footer>
  );
}
