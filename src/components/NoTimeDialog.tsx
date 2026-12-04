"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/client";

/**
 * Shown when a game cannot start or continue for lack of game time. The rest of the site stays
 * usable: this only closes the way into the game. "Partner Top-Up" appears only when a partner
 * integration is configured and approved (partnerTopUpUrl is null otherwise).
 */
export function NoTimeDialog({ partnerTopUpUrl }: { partnerTopUpUrl: string | null }) {
  const { d } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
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
        {d.gameTime.noTimeTitle}
      </h2>
      <p id="no-time-body" className="mt-3 text-body text-ink-2">
        {d.gameTime.noTimeBody}
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link href="/game-time" className="btn btn-primary">
          {d.gameTime.buyTime}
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
