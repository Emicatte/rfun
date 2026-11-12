import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { RingMark } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-white/[0.07] bg-ink-1">
      <div className="shell grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <div className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-extrabold">
            <RingMark size={24} /> {BRAND.name}
          </div>
          <p className="meta mt-3">
            Games and creative tools in one place. Every title here is a separate product with its own operator; each product page says
            who runs it.
          </p>
        </div>
        <FooterCol
          title="Explore"
          links={[
            ["/games", "All titles"],
            ["/games?category=multiplayer", "Multiplayer"],
            ["/games?category=arcade", "Arcade"],
            ["/rfun", "Rfun"],
          ]}
        />
        <FooterCol
          title="Help"
          links={[
            ["/support", "Support"],
            ["/support#recharges", "Recharges"],
            ["/profile", "Your account"],
          ]}
        />
        <FooterCol
          title="Legal"
          links={[
            ["/legal/terms", "Terms"],
            ["/legal/privacy", "Privacy"],
            ["/legal/company", "Company information"],
          ]}
        />
      </div>
      <div className="shell flex flex-col gap-2 border-t border-white/[0.06] py-6 text-xs text-faint md:flex-row md:justify-between">
        <p>{BRAND.name} is a working name. Company details are published on the company information page once confirmed.</p>
        <p>Age ratings: titles show their classification when one has been issued.</p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="font-sans text-sm font-semibold tracking-normal text-paper">{title}</h2>
      <ul className="mt-3 space-y-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-sm text-mute hover:text-paper">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
