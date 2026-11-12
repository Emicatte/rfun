"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { IconSearch } from "@/components/icons";

/** Search lives in the URL (?q=), so results are shareable and the back button works. */
export function CatalogSearch({ initial }: { initial: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(initial);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setValue(initial), [initial]);

  const push = (v: string) => {
    const next = new URLSearchParams(params.toString());
    if (v.trim()) next.set("q", v.trim());
    else next.delete("q");
    const s = next.toString();
    start(() => router.replace(s ? `${path}?${s}` : path, { scroll: false }));
  };

  return (
    <form
      role="search"
      className="relative w-full md:w-[22rem]"
      onSubmit={(e) => {
        e.preventDefault();
        push(value);
      }}
    >
      <label htmlFor="catalog-q" className="sr-only">
        Search titles
      </label>
      <IconSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute" />
      <input
        id="catalog-q"
        type="search"
        value={value}
        placeholder="Search titles"
        autoComplete="off"
        maxLength={80}
        onChange={(e) => {
          setValue(e.target.value);
          if (timer.current) clearTimeout(timer.current);
          const v = e.target.value;
          timer.current = setTimeout(() => push(v), 250);
        }}
        className="field h-12 rounded-full pl-11 pr-4"
        data-testid="catalog-search"
      />
      {pending && <span className="absolute right-4 top-1/2 size-2 -translate-y-1/2 animate-pulse rounded-full bg-volt" aria-hidden="true" />}
    </form>
  );
}
