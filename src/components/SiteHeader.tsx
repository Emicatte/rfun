import Link from "next/link";
import { currentUser } from "@/server/auth/current";
import { HeaderNav } from "./HeaderNav";
import { Logo } from "./Logo";
import { BRAND } from "@/lib/brand";

export const NAV = [
  { href: "/", label: "Discover" },
  { href: "/games", label: "Games" },
  { href: "/games?category=multiplayer", label: "Multiplayer" },
  { href: "/rfun", label: "Rfun Studio" },
  { href: "/support", label: "Support" },
];

export async function SiteHeader() {
  const user = await currentUser();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="page flex h-[var(--header-h)] items-center gap-10">
        <Link href="/" aria-label={`${BRAND.name} home`} className="rounded-md">
          <Logo />
        </Link>
        <HeaderNav
          items={NAV}
          account={user ? { href: "/profile", label: user.displayName || user.email || "Account", admin: user.role === "admin" } : null}
        />
      </div>
    </header>
  );
}
