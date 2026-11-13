import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { Logo } from "./Logo";

const COLUMNS: { title: string; links: [string, string][] }[] = [
  {
    title: "Play",
    links: [
      ["/games", "All titles"],
      ["/games?category=multiplayer", "Multiplayer"],
      ["/games?category=arcade", "Arcade"],
    ],
  },
  { title: "Create", links: [["/rfun", "Rfun"]] },
  {
    title: "Help",
    links: [
      ["/support", "Support"],
      ["/support#recharges", "Recharges"],
      ["/profile", "Your account"],
    ],
  },
  {
    title: "Legal",
    links: [
      ["/legal/terms", "Terms"],
      ["/legal/privacy", "Privacy"],
      ["/legal/company", "Company information"],
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="page grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))]">
        <div className="col-span-2 max-w-xs md:col-span-1">
          <Logo />
          <p className="mt-4 text-body-sm text-ink-2">
            Games, multiplayer and AI creation in one place. Each title is its own product; its page says who runs it.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-label text-ink" style={{ fontStretch: "100%" }}>
              {col.title}
            </h2>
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
          <p>{BRAND.name} is a working name. Company details appear on the company information page once confirmed.</p>
          <p>Titles show an age rating only when one has been issued.</p>
        </div>
      </div>
    </footer>
  );
}
