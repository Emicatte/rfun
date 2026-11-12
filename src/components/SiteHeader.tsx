import Link from "next/link";
import { currentUser } from "@/server/auth/current";
import { Logo } from "./Logo";
import { HeaderNav } from "./HeaderNav";

export const NAV = [
  { href: "/", label: "Discover" },
  { href: "/games", label: "Games" },
  { href: "/games?category=multiplayer", label: "Multiplayer" },
  { href: "/rfun", label: "Rfun" },
  { href: "/support", label: "Support" },
];

export async function SiteHeader() {
  const user = await currentUser();
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-0/80 backdrop-blur-xl">
      <div className="shell flex h-16 items-center gap-6">
        <Link href="/" aria-label="Home" className="text-paper">
          <Logo />
        </Link>
        <HeaderNav
          items={NAV}
          account={user ? { href: "/profile", label: user.displayName || user.email || "Profile", admin: user.role === "admin" } : null}
        />
      </div>
    </header>
  );
}
