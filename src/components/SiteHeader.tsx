import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { currentUser } from "@/server/auth/current";
import { oidcSettings } from "@/server/auth/oidc";
import { getDb } from "@/server/db";
import { gameTimeOn } from "@/server/game-time/request";
import { getState } from "@/server/game-time/sessions";
import { HeaderNav } from "./HeaderNav";
import { Logo } from "./Logo";

export async function SiteHeader() {
  const [user, { d, t }, metered] = await Promise.all([currentUser(), getI18n(), gameTimeOn()]);
  // The balance is read (and any abandoned session closed) on the server; the header only shows it.
  const gameTime = user && metered ? (await getState(await getDb(), user.id)).availableSeconds : null;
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
          gameTime={gameTime}
        />
      </div>
    </header>
  );
}
