"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { formatGameTime, GAME_TIME_EVENT, type GameTimeEventDetail } from "@/lib/duration";
import { IconClock } from "./icons";

/** The signed-in player's balance. Display only: the figure comes from the server (and the game page). */
export function GameTimeBadge({ seconds, className = "", inMenu = false }: { seconds: number; className?: string; inMenu?: boolean }) {
  const { d } = useI18n();
  const [value, setValue] = useState(seconds);
  useEffect(() => setValue(seconds), [seconds]);
  useEffect(() => {
    const on = (e: Event) => setValue((e as CustomEvent<GameTimeEventDetail>).detail.seconds);
    // Coming back to the tab: read the balance again (a top-up may have arrived meanwhile). The game
    // page sends its own figure, so it is not asked there.
    const refresh = async () => {
      if (document.hidden || location.pathname.startsWith("/arcade/")) return;
      const res = await fetch("/api/game-time", { cache: "no-store" }).catch(() => null);
      const data = res?.ok ? ((await res.json()) as { availableSeconds?: number }) : null;
      if (typeof data?.availableSeconds === "number") setValue(data.availableSeconds);
    };
    window.addEventListener(GAME_TIME_EVENT, on);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(GAME_TIME_EVENT, on);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return (
    <Link
      href="/game-time"
      className={`btn btn-text shrink-0 px-2 tabular-nums ${inMenu ? "" : "btn-sm"} ${value === 0 ? "text-ink-2" : ""} ${className}`}
      data-testid="game-time-badge"
      title={`${d.gameTime.label} ${formatGameTime(value)}`}
    >
      <IconClock size={17} />
      <span>
        {/* Narrow desktop widths (tablets) keep only the figure. */}
        <span className={inMenu ? "" : "max-xl:sr-only"}>{d.gameTime.label} </span>
        <span className="font-semibold">{formatGameTime(value)}</span>
      </span>
    </Link>
  );
}
