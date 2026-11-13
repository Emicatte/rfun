import { useId } from "react";
import { BRAND } from "@/lib/brand";

/**
 * The mark: a ring (a portal into each product) with one body in orbit. The orbit is cut out of
 * the ring, so the dot reads as moving past it rather than stuck on it. The dot is the only
 * accent in the logo; the ring takes the text colour, so the mark works on light and dark.
 */
export function RingMark({ size = 24, spin = false, title }: { size?: number; spin?: boolean; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} className="shrink-0">
      {title && <title>{title}</title>}
      <mask id={`rw-gap-${id}`}>
        <rect width="32" height="32" fill="#fff" />
        <circle cx="23.8" cy="8.2" r="6" fill="#000" />
      </mask>
      <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="3.8" mask={`url(#rw-gap-${id})`} />
      <g className={spin ? "orbit-spin" : undefined}>
        <circle cx="23.8" cy="8.2" r="3.5" fill="var(--color-accent)" />
      </g>
    </svg>
  );
}

/** Full lockup. `tone="light"` for dark surfaces (media panels). */
export function Logo({ size = "md", tone = "ink" }: { size?: "md" | "lg"; tone?: "ink" | "light" }) {
  const big = size === "lg";
  return (
    <span
      className={`inline-flex items-center gap-2 font-[760] leading-none tracking-[-0.035em] ${big ? "text-[1.6rem]" : "text-[1.25rem]"} ${tone === "light" ? "text-on-media" : "text-ink"}`}
      style={{ fontStretch: "115%" }}
    >
      <RingMark size={big ? 30 : 24} />
      <span>{BRAND.name}</span>
    </span>
  );
}
