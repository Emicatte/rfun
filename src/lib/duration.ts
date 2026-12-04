/** Game time for display: 9296 → "02h 34m 56s". Never negative; hours grow past 99. */
export function formatGameTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}h ${pad(m)}m ${pad(s % 60)}s`;
}

/** Sent by the game page as the countdown moves, so the header shows the same figure. */
export const GAME_TIME_EVENT = "rfun:game-time";
export type GameTimeEventDetail = { seconds: number };
