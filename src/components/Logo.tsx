import { BRAND } from "@/lib/brand";

/** The ring: a portal you step through, with one body in orbit (the only volt in the mark). */
export function RingMark({ size = 22, spin = false }: { size?: number; spin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <circle cx="16" cy="16" r="11.5" fill="none" stroke="currentColor" strokeWidth="4" />
      <g className={spin ? "orbit-spin" : undefined}>
        <circle cx="26.2" cy="7.6" r="3.6" fill="var(--color-volt)" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-[family-name:var(--font-display)] text-[1.05rem] font-extrabold tracking-[-0.03em]">
      <RingMark />
      <span>{BRAND.name}</span>
    </span>
  );
}
