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
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const desktopLinks = items.map((it) => {
    const active = isActive(it.href, path, category);
    return (
      <Link
        key={it.href}
        href={it.href}
        aria-current={active ? "page" : undefined}
        className={`relative flex h-[var(--header-h)] items-center px-3 text-[0.9375rem] font-medium transition-colors duration-150 ${
          active ? "text-ink" : "text-ink-2 hover:text-ink"
        }`}
      >
        {it.label}
        <span
          aria-hidden="true"
          className={`absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-accent transition-transform duration-200 ease-out ${active ? "scale-x-100" : "scale-x-0"}`}
        />
      </Link>
    );
  });

  const signInHref = `/auth/login?returnTo=${encodeURIComponent(path)}`;

  return (
    <>
      <nav aria-label="Main" className="hidden flex-1 items-center md:flex">
        {desktopLinks}
      </nav>
      <div className="ml-auto hidden items-center gap-2 md:flex">
        {account?.admin && (
          <Link href="/admin" className="btn btn-text btn-sm text-ink-2">
            Admin
          </Link>
        )}
        {account ? (
          <Link href={account.href} className="btn btn-secondary btn-sm max-w-[15rem]" aria-label={`Account: ${account.label}`}>
            <IconUser size={17} />
            <span className="truncate">{account.label}</span>
          </Link>
        ) : (
          <a href={signInHref} className="btn btn-secondary btn-sm">
            Sign in
          </a>
        )}
      </div>

      <button
        type="button"
        className="btn btn-secondary ml-auto size-11 p-0 md:hidden"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <IconClose /> : <IconMenu />}
      </button>
      {open && (
        <div id="mobile-nav" className="sheet-enter fixed inset-x-0 top-[var(--header-h)] z-50 border-b border-line bg-surface shadow-[var(--shadow-pop)] md:hidden">
          <nav aria-label="Main" className="page flex flex-col py-2">
            {items.map((it) => {
              const active = isActive(it.href, path, category);
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-12 items-center justify-between border-b border-line text-body-lg font-medium last:border-0 ${active ? "text-ink" : "text-ink-2"}`}
                >
                  {it.label}
                  {active && <span className="size-2 rounded-full bg-accent" aria-hidden="true" />}
                </Link>
              );
            })}
          </nav>
          <div className="page flex gap-3 border-t border-line py-4">
            {account ? (
              <Link href={account.href} className="btn btn-secondary flex-1">
                <IconUser size={17} /> <span className="truncate">{account.label}</span>
              </Link>
            ) : (
              <a href={signInHref} className="btn btn-secondary flex-1">
                Sign in
              </a>
            )}
            {account?.admin && (
              <Link href="/admin" className="btn btn-secondary">
                Admin
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
