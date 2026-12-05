"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { GAME_TIME_EVENT, type GameTimeEventDetail } from "@/lib/duration";

/**
 * Shown when a game cannot start or continue for lack of game time. The rest of the site stays
 * usable: this only closes the way into the game. "Partner Top-Up" appears only when a partner
 * integration is configured and approved (partnerTopUpUrl is null otherwise). Without direct
 * purchases (GAME_TIME_PURCHASES) the first action says "Add game time", not "Buy": nothing can be
 * bought yet, and the page it opens says so.
 */
export function NoTimeDialog({ partnerTopUpUrl, purchases = false, onPlay }: { partnerTopUpUrl: string | null; purchases?: boolean; onPlay?: () => void }) {
  const { d } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [back, setBack] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  // New time can arrive while this is open (a top-up elsewhere): look every 15 s and on focus.
  // Nothing starts by itself; the player chooses to play.
  useEffect(() => {
    const check = async () => {
      if (document.hidden) return;
      const res = await fetch("/api/game-time", { cache: "no-store" }).catch(() => null);
      const data = res?.ok ? ((await res.json()) as { availableSeconds?: number }) : null;
      const secs = data?.availableSeconds ?? 0;
      if (secs > 0) {
        window.dispatchEvent(new CustomEvent<GameTimeEventDetail>(GAME_TIME_EVENT, { detail: { seconds: secs } }));
        setBack(true);
      }
    };
    const id = setInterval(check, 15_000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", check);
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="no-time-title"
      aria-describedby="no-time-body"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[var(--radius-lg)] border border-line bg-surface p-6 text-ink shadow-[var(--shadow-lift)] backdrop:bg-black/60 sm:p-8"
      data-testid="no-time-dialog"
      onCancel={(e) => e.preventDefault()}
    >
      <h2 id="no-time-title" className="text-h3">
        {back ? d.gameTime.timeAvailable : d.gameTime.noTimeTitle}
      </h2>
      {!back && (
        <p id="no-time-body" className="mt-3 text-body text-ink-2">
          {d.gameTime.noTimeBody}
        </p>
      )}
      <div className="mt-7 flex flex-wrap gap-3">
        {back && onPlay && (
          <button type="button" className="btn btn-primary" onClick={onPlay} data-testid="play-again-with-time">
            {d.gameTime.playNow}
          </button>
        )}
        <Link href="/game-time" className={back ? "btn btn-secondary" : "btn btn-primary"}>
          {purchases ? d.gameTime.buyTime : d.gameTime.pageTitle}
        </Link>
        {partnerTopUpUrl && (
          <a href={partnerTopUpUrl} className="btn btn-secondary" rel="noopener noreferrer">
            {d.gameTime.partnerTopUp}
          </a>
        )}
        {/* A full navigation: the game page and everything it loaded are gone. */}
        <a href="/games" className="btn btn-text">
          {d.gameTime.backToGames}
        </a>
      </div>
    </dialog>
  );
}
