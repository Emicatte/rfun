"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { LOCALE_NAMES, LOCALE_PARAM, LOCALES, HTML_LANG } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { IconGlobe } from "./icons";

/**
 * The language menu: plain links to the same page with ?lang=xx, which proxy.ts turns into the
 * language cookie. Full page loads on purpose, so <html lang> and its direction change with it.
 */
export function LanguageMenu({ align = "end", className = "", compact = false }: { align?: "start" | "end"; className?: string; compact?: boolean }) {
  const { locale, d } = useI18n();
  const path = usePathname();
  const params = useSearchParams();
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onDoc = (e: MouseEvent) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const hrefFor = (code: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(LOCALE_PARAM, code);
    return `${path}?${next.toString()}`;
  };

  return (
    <details ref={ref} className={`lang-menu relative ${className}`} data-testid="language-menu">
      <summary className="btn btn-text btn-sm list-none [&::-webkit-details-marker]:hidden" aria-label={`${d.common.language}: ${LOCALE_NAMES[locale]}`}>
        <IconGlobe size={17} />
        <span className={compact ? "max-lg:sr-only" : ""}>{LOCALE_NAMES[locale]}</span>
      </summary>
      <ul
        className={`absolute top-full z-[60] mt-2 w-48 overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface py-1 shadow-[var(--shadow-pop)] ${align === "end" ? "end-0" : "start-0"}`}
      >
        {LOCALES.map((code) => (
          <li key={code}>
            <a
              href={hrefFor(code)}
              lang={HTML_LANG[code]}
              hrefLang={HTML_LANG[code]}
              aria-current={code === locale ? "true" : undefined}
              data-locale={code}
              className={`flex min-h-10 items-center justify-between px-4 text-body-sm hover:bg-surface-2 ${code === locale ? "font-semibold text-ink" : "text-ink-2"}`}
            >
              {LOCALE_NAMES[code]}
              {code === locale && <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
