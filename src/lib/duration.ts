/**
 * Game time for display, sized to what is left: 9296 → "2h 34m 56s", 335 → "5m 35s", 9 → "9s".
 * Units after the first are two digits, so the width only changes when a unit appears or goes.
 */
export function formatGameTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}h ${pad(m)}m ${pad(s % 60)}s`;
  if (m > 0) return `${m}m ${pad(s % 60)}s`;
  return `${s}s`;
}

/** Sent by the game page as the countdown moves, so the header shows the same figure. */
export const GAME_TIME_EVENT = "rfun:game-time";
export type GameTimeEventDetail = { seconds: number };
