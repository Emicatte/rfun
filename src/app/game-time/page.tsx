import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { formatGameTime } from "@/lib/duration";
import { currentUser } from "@/server/auth/current";
import { getDb } from "@/server/db";
import { partnerTopUpUrl, welcomeSeconds } from "@/server/game-time/config";
import { gameTimeOn } from "@/server/game-time/request";
import { getState } from "@/server/game-time/sessions";
import { welcomePending } from "@/server/game-time/welcome";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.gameTime.pageTitle };
}

/**
 * Where "Buy Game Time" leads. No purchase exists yet, and this page says so instead of showing a
 * checkout that cannot work. Partner top-up appears only once a partner integration is approved.
 */
export default async function GameTimePage() {
  if (!(await gameTimeOn())) notFound();
  const [{ d }, user] = await Promise.all([getI18n(), currentUser()]);
  const g = d.gameTime;
  const db = user ? await getDb() : null;
  const seconds = user && db ? (await getState(db, user.id)).availableSeconds : null;
  // Temporary welcome credit: shown until this account has received it.
  const welcome = user && db && (await welcomePending(db, user.id)) ? welcomeSeconds() : 0;
  const partner = partnerTopUpUrl();
  return (
    <div className="page max-w-2xl pb-[var(--section-y)] pt-10 md:pt-14">
      <p className="eyebrow">{g.label}</p>
      <h1 className="mt-3 text-h1">{g.pageTitle}</h1>
      {seconds !== null ? (
        <p className="mt-6 text-body-lg">
          <span className="text-ink-2">{g.balance}:</span>{" "}
          <span className="font-semibold tabular-nums" data-testid="game-time-page-balance">
            {formatGameTime(seconds)}
          </span>
        </p>
      ) : (
        <a href="/auth/login?returnTo=/game-time" className="btn btn-primary mt-6">
          {d.common.signIn}
        </a>
      )}
      {welcome > 0 && (
        <section className="card mt-8 p-6" data-testid="welcome-credit">
          <h2 className="text-h4">{g.welcomeTitle.replace("{time}", formatGameTime(welcome))}</h2>
          <p className="mt-2 text-body text-ink-2">{g.welcomeBody}</p>
          <a href="/auth/login?returnTo=/game-time" className="btn btn-primary mt-5">
            {g.welcomeRefresh}
          </a>
        </section>
      )}
      <section className="card mt-8 p-6">
        <h2 className="text-h4">{g.buyTime}</h2>
        <p className="mt-2 text-body text-ink-2" data-testid="purchase-unavailable">
          {g.buyUnavailable}
        </p>
        {partner && (
          <a href={partner} className="btn btn-secondary mt-5" rel="noopener noreferrer">
            {g.partnerTopUp}
          </a>
        )}
      </section>
      <p className="mt-6 text-body-sm text-ink-2">{g.meteredNote}</p>
      <p className="mt-2 text-body-sm text-ink-2">{g.noCashValue}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {user && (
          <a href="/profile#game-time" className="btn btn-secondary">
            {g.seeHistory}
          </a>
        )}
        <a href="/games" className="btn btn-text">
          {g.backToGames}
        </a>
      </div>
    </div>
  );
}
