import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { localizeProduct } from "@/i18n/catalog";
import { getI18n } from "@/i18n/server";
import { getProduct } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/auth/current";
import { contentPolicy, flag, idlePauseSeconds, partnerTopUpUrl } from "@/server/game-time/config";
import { gameTimeStatus } from "@/server/game-time/request";
import { checkLaunch } from "@/server/launch";
import { ArcadePlayer } from "./ArcadePlayer";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [p, { d, t }] = await Promise.all([getProduct(await getDb(), (await params).slug), getI18n()]);
  return { title: p ? t(d.meta.play, { name: p.name }) : d.meta.notFound };
}

export default async function ArcadePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const en = await getProduct(await getDb(), slug);
  const product = en && localizeProduct(en, (await getI18n()).locale);
  if (!product || product.status !== "active" || product.launchMode === "redirect") notFound();
  const launch = checkLaunch(product);
  if (!launch.ok || launch.mode === "redirect") notFound();
  const status = await gameTimeStatus();
  const policy = contentPolicy(product);
  if (status !== "off" && policy === "DISABLED") notFound();
  if (status === "unavailable" && policy === "METERED") {
    // Game time is switched on but cannot run (configuration): closed, not free, and not "no time".
    const { d } = await getI18n();
    return (
      <div className="page max-w-xl pb-[var(--section-y)] pt-16 text-center" data-testid="game-time-unavailable">
        <h1 className="text-h2">{d.gameTime.unavailableTitle}</h1>
        <p className="mt-3 text-body-lg text-ink-2">{d.gameTime.unavailableBody}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href={`/games/${product.slug}`} className="btn btn-primary">
            {d.gameTime.backToGames}
          </a>
        </div>
      </div>
    );
  }
  const metered = status === "on" && policy === "METERED";
  if (metered && !(await currentUser())) {
    // Game time belongs to an account: nothing loads until the player signs in.
    const { d } = await getI18n();
    return (
      <div className="page max-w-xl pb-[var(--section-y)] pt-16 text-center" data-testid="game-sign-in">
        <h1 className="text-h2">{d.gameTime.signInTitle}</h1>
        <p className="mt-3 text-body-lg text-ink-2">{d.gameTime.signInBody}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href={`/auth/login?returnTo=${encodeURIComponent(`/arcade/${product.slug}`)}`} className="btn btn-primary">
            {d.common.signIn}
          </a>
          <a href={`/games/${product.slug}`} className="btn btn-text">
            {d.gameTime.backToGames}
          </a>
        </div>
      </div>
    );
  }
  return (
    <ArcadePlayer
      gameTime={{ enabled: metered, partnerTopUpUrl: partnerTopUpUrl(), purchases: flag("GAME_TIME_PURCHASES"), idleSeconds: idlePauseSeconds() }}
      slug={product.slug}
      name={product.name}
      mode={launch.mode}
      src={launch.mode === "embed" ? launch.path : launch.url}
      controls={product.controls}
    />
  );
}
