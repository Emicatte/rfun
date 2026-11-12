"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { IconClose, IconMenu, IconUser } from "./icons";

type Item = { href: string; label: string };

function isActive(href: string, path: string, category: string | null) {
  const [p, q] = href.split("?");
  if (p === "/") return path === "/";
  if (q) return path === p && q === `category=${category}`;
  if (p === "/games") return path.startsWith("/games") && category !== "multiplayer";
  return path.startsWith(p!);
}

export function HeaderNav({ items, account }: { items: Item[]; account: { href: string; label: string; admin: boolean } | null }) {
  const path = usePathname();
  const params = useSearchParams();
  const category = params.get("category");
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path, category]);

  const links = items.map((it) => {
    const active = isActive(it.href, path, category);
    return (
      <Link
        key={it.href}
        href={it.href}
        aria-current={active ? "page" : undefined}
        className={`relative rounded-md px-3 py-2 text-[0.95rem] font-medium transition-colors ${active ? "text-paper" : "text-mute hover:text-paper"}`}
      >
        {it.label}
        {active && <span className="absolute inset-x-3 -bottom-[13px] h-[2px] rounded bg-volt max-md:hidden" aria-hidden="true" />}
      </Link>
    );
  });

  const accountLink = account ? (
    <Link href={account.href} className="inline-flex max-w-[16rem] items-center gap-2 rounded-full border border-white/15 py-1.5 pl-2 pr-3.5 text-sm font-medium hover:border-white/40">
      <IconUser size={18} />
      <span className="truncate">{account.label}</span>
    </Link>
  ) : (
    <a href={`/auth/login?returnTo=${encodeURIComponent(path)}`} className="btn btn-ghost btn-sm">
      Sign in
    </a>
  );

  return (
    <>
      <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
        {links}
      </nav>
      <div className="ml-auto hidden items-center gap-3 md:flex">
        {account?.admin && (
          <Link href="/admin" className="text-sm font-medium text-mute hover:text-paper">
            Admin
          </Link>
        )}
        {accountLink}
      </div>
      <button
        type="button"
        className="ml-auto inline-flex size-11 items-center justify-center rounded-full border border-white/15 md:hidden"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <IconClose /> : <IconMenu />}
      </button>
      {open && (
        <div id="mobile-nav" className="fixed inset-x-0 top-16 z-50 border-b border-white/10 bg-ink-1 md:hidden">
          <nav aria-label="Main" className="shell flex flex-col py-3 [&>a]:py-3 [&>a]:text-lg">
            {links}
            {account?.admin && (
              <Link href="/admin" className="px-3 text-mute">
                Admin
              </Link>
            )}
            <div className="mt-2 border-t border-white/10 px-3 pt-4">{accountLink}</div>
          </nav>
        </div>
      )}
    </>
  );
}
