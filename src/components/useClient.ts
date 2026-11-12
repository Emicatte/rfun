"use client";

import { useSyncExternalStore } from "react";

function mq(query: string) {
  return {
    subscribe(cb: () => void) {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    get: () => window.matchMedia(query).matches,
  };
}

/** Media query that renders as `fallback` on the server and settles after hydration. */
export function useMedia(query: string, fallback = false): boolean {
  const m = mq(query);
  return useSyncExternalStore(m.subscribe, m.get, () => fallback);
}

export const useReducedMotion = () => useMedia("(prefers-reduced-motion: reduce)", true);
/** Phone or tablet: coarse pointer and no hover. Desktop-only titles are not launched there. */
export const useTouchOnly = () => useMedia("(pointer: coarse) and (hover: none)", false);
