import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { currentUser } from "@/server/auth/current";
import { oidcSettings } from "@/server/auth/oidc";
import { HeaderNav } from "./HeaderNav";
import { Logo } from "./Logo";

export async function SiteHeader() {
  const [user, { d, t }] = await Promise.all([currentUser(), getI18n()]);
  const nav = [
    { href: "/", label: d.nav.discover },
    { href: "/games", label: d.nav.games },
    { href: "/games?category=multiplayer", label: d.nav.multiplayer },
    { href: "/rfun", label: d.nav.studio },
    { href: "/support", label: d.nav.support },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="page flex h-[var(--header-h)] items-center gap-10">
        <Link href="/" aria-label={t(d.nav.home)} className="rounded-md">
          <Logo />
        </Link>
        <HeaderNav
          items={nav}
          account={user ? { href: "/profile", label: user.displayName || user.email || d.common.account, admin: user.role === "admin" } : null}
          signIn={oidcSettings() !== null}
        />
      </div>
    </header>
  );
}
