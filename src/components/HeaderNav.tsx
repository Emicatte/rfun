"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { IconClose, IconMenu, IconUser } from "./icons";
import { GameTimeBadge } from "./GameTimeBadge";
import { LanguageMenu } from "./LanguageMenu";

type Item = { href: string; label: string };

function isActive(href: string, path: string, category: string | null) {
  const [p, q] = href.split("?");
  if (p === "/") return path === "/";
  if (q) return path === p && q === `category=${category}`;
  if (p === "/games") return path.startsWith("/games") && category !== "multiplayer";
  return path.startsWith(p!);
}

/** signIn is false when this deployment has no sign-in (showcase): then no button that cannot work. */
export function HeaderNav({
  items,
  account,
  signIn,
  gameTime = null,
}: {
  items: Item[];
  account: { href: string; label: string; admin: boolean } | null;
  signIn: boolean;
  /** Seconds of game time, when it is metered and someone is signed in. */
  gameTime?: number | null;
}) {
  const { d, t } = useI18n();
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
        className={`relative flex h-[var(--header-h)] items-center px-3.5 text-[1rem] font-medium transition-colors duration-150 ${gameTime !== null ? "max-lg:px-2" : ""} ${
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
      <nav aria-label={d.nav.main} className="hidden flex-1 items-center md:flex">
        {desktopLinks}
      </nav>
      <div className="ms-auto hidden items-center gap-2 md:flex">
        {/* With the game-time balance, tablet widths keep the language and account as icons. */}
        <LanguageMenu compact={gameTime !== null} />
        {gameTime !== null && <GameTimeBadge seconds={gameTime} />}
        {account?.admin && (
          <Link href="/admin" className="btn btn-text btn-sm text-ink-2">
            {d.nav.admin}
          </Link>
        )}
        {account ? (
          <Link href={account.href} className="btn btn-secondary btn-sm max-w-[15rem]" aria-label={t(d.nav.accountLabel, { name: account.label })}>
            <IconUser size={17} />
            <span className={`truncate ${gameTime !== null ? "max-lg:sr-only" : ""}`}>{account.label}</span>
          </Link>
        ) : (
          signIn && (
            <a href={signInHref} className="btn btn-secondary btn-sm">
              {d.common.signIn}
            </a>
          )
        )}
      </div>

      <button
        type="button"
        className="btn btn-secondary ms-auto size-11 p-0 md:hidden"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? d.nav.closeMenu : d.nav.openMenu}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <IconClose /> : <IconMenu />}
      </button>
      {open && (
        // The page under an open menu is dimmed and closes it when tapped. The header's backdrop
        // blur makes it the box `fixed` children are placed in, so the height is explicit (with
        // inset-0 the layer had no height and nothing was dimmed).
        <div
          className="fixed inset-x-0 top-[var(--header-h)] z-40 h-[calc(100dvh-var(--header-h))] bg-black/40 md:hidden"
          aria-hidden="true"
          data-testid="menu-scrim"
          onClick={() => setOpen(false)}
        />
      )}
      {open && (
        <div id="mobile-nav" className="sheet-enter fixed inset-x-0 top-[var(--header-h)] z-50 border-b border-line bg-surface shadow-[var(--shadow-pop)] md:hidden">
          <nav aria-label={d.nav.main} className="page flex flex-col py-2">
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
          <div className="page border-t border-line py-2">
            <LanguageMenu align="start" />
          </div>
          {gameTime !== null && (
            <div className="page border-t border-line py-2">
              <GameTimeBadge seconds={gameTime} className="-ms-2" inMenu />
            </div>
          )}
          {(account || signIn) && (
            <div className="page flex gap-3 border-t border-line py-4">
              {account ? (
                <Link href={account.href} className="btn btn-secondary flex-1">
                  <IconUser size={17} /> <span className="truncate">{account.label}</span>
                </Link>
              ) : (
                <a href={signInHref} className="btn btn-secondary flex-1">
                  {d.common.signIn}
                </a>
              )}
              {account?.admin && (
                <Link href="/admin" className="btn btn-secondary">
                  {d.nav.admin}
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
