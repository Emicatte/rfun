import { useId } from "react";
import { BRAND } from "@/lib/brand";

/**
 * The mark: a ring (a portal into each product) with one body in orbit. The orbit is cut out of
 * the ring, so the dot reads as moving past it rather than stuck on it. On light surfaces the
 * ring is the forest-green accent and the dot the warm sand highlight; on dark ones the ring
 * turns white.
 */
export function RingMark({ size = 24, spin = false, title, tone = "ink" }: { size?: number; spin?: boolean; title?: string; tone?: "ink" | "light" }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} className="shrink-0">
      {title && <title>{title}</title>}
      <mask id={`rw-gap-${id}`}>
        <rect width="32" height="32" fill="#fff" />
        <circle cx="23.8" cy="8.2" r="6" fill="#000" />
      </mask>
      <circle cx="16" cy="16" r="11" fill="none" stroke={tone === "light" ? "currentColor" : "var(--color-accent)"} strokeWidth="3.8" mask={`url(#rw-gap-${id})`} />
      <g className={spin ? "orbit-spin" : undefined}>
        <circle cx="23.8" cy="8.2" r="3.5" fill="var(--color-warm)" />
      </g>
    </svg>
  );
}

/** Full lockup. `tone="light"` for dark surfaces (media panels). */
export function Logo({ size = "md", tone = "ink" }: { size?: "md" | "lg"; tone?: "ink" | "light" }) {
  const big = size === "lg";
  return (
    <span
      className={`inline-flex items-center gap-2 font-[700] leading-none tracking-[-0.04em] ${big ? "text-[1.65rem]" : "text-[1.3rem]"} ${tone === "light" ? "text-on-media" : "text-ink"}`}
    >
      <RingMark size={big ? 30 : 24} tone={tone} />
      <span>{BRAND.name}</span>
    </span>
  );
}
