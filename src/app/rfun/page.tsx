import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HoverVideo } from "@/components/HoverVideo";
import { IconExternal } from "@/components/icons";
import { PlayButton } from "@/components/PlayButton";
import { SectionHeader } from "@/components/ui";
import { RFUN_SAMPLES } from "@/content/rfun-samples";
import { localizeProduct } from "@/i18n/catalog";
import { getI18n } from "@/i18n/server";
import { getProduct } from "@/server/catalog/service";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { d } = await getI18n();
  return { title: d.meta.studio, description: d.meta.studioDescription };
}

/**
 * Gateway, not a copy: Rfun is an independent product with its own site, brand and account.
 * This page introduces it with a few of its own published samples and sends people there.
 * Facts come from the catalog entry (verified against Rfun's repository on 2026-11-12).
 */
const CURATED = ["rfun-fox", "hero-portrait", "rfun-paper-valley", "rfun-clay-harbor", "rfun-freediver", "rfun-gelato"];

export default async function RfunPage() {
  const en = await getProduct(await getDb(), "rfun");
  if (!en) notFound();
  const { d, t, locale } = await getI18n();
  const rfun = localizeProduct(en, locale);
  const video = rfun.previewVideo;
  const samples = CURATED.map((id) => RFUN_SAMPLES.find((s) => s.src.includes(id))).filter((s): s is NonNullable<typeof s> => !!s);
  const host = new URL(rfun.launchUrl).host;

  return (
    <div>
      <header className="page grid items-center gap-10 pb-[var(--section-y)] pt-10 md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-14">
        <div className="enter">
          <p className="eyebrow">{d.studio.eyebrow}</p>
          <h1 className="mt-3 text-h1">{rfun.name}</h1>
          <p className="mt-4 max-w-lg text-body-lg text-ink-2">{rfun.tagline}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <PlayButton slug="rfun" name={rfun.name} status={rfun.status} devices={rfun.supportedDevices} verb={d.play.open} external size="lg" />
            <Link href="/games/rfun" className="btn btn-secondary">
              {d.common.details}
            </Link>
          </div>
          <p className="mt-4 flex items-start gap-2 text-caption text-ink-2">
            <IconExternal size={14} className="mt-0.5 shrink-0" />
            <span>
              {t(d.studio.opens, { host })} {rfun.accountNote}
            </span>
          </p>
        </div>
        {video && (
          <figure className="media rounded-[var(--radius-xl)] shadow-[var(--shadow-media)]">
            <div className="relative aspect-[16/9]">
              <Image src={video.poster} alt={rfun.cover?.alt ?? ""} fill priority sizes="(min-width:1024px) 56vw, 100vw" className="object-cover" />
              <HoverVideo src={video.src} poster={video.poster} alt={rfun.cover?.alt ?? ""} autoPlay className="absolute inset-0 size-full object-cover" />
            </div>
            {video.caption && <figcaption className="media-tag absolute start-3 top-3">{video.caption}</figcaption>}
          </figure>
        )}
      </header>

      <section className="border-y border-line bg-surface" aria-labelledby="can">
        <div className="page section grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div>
            <SectionHeader id="can" eyebrow={d.studio.whatItDoes} title={d.studio.whatItDoesTitle} />
            <p className="mt-4 max-w-md text-body text-ink-2">{rfun.description}</p>
          </div>
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {rfun.highlights.map((h) => (
              <li key={h} className="flex gap-3 border-t border-line py-4 text-body-sm">
                <span className="mt-[0.5em] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                {h}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="page section" aria-labelledby="made">
        <SectionHeader id="made" eyebrow={d.studio.madeWith} title={d.studio.samples} lead={locale === "en" ? d.studio.samplesLead : `${d.studio.samplesLead} ${d.studio.promptNote}`} />
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {samples.map((s) => (
            <li key={s.src}>
              <figure className="group">
                <div className="media aspect-[4/3] rounded-[var(--radius-lg)]">
                  <Image
                    src={s.src}
                    alt={s.alt}
                    fill
                    sizes="(min-width:1024px) 30vw, (min-width:640px) 45vw, 100vw"
                    placeholder={s.blurDataURL ? "blur" : "empty"}
                    blurDataURL={s.blurDataURL}
                    className="media-zoom object-cover"
                  />
                </div>
                <figcaption className="mt-3">
                  <span className="block text-label text-ink">{t(d.studio.sampleLabel, { model: s.model })}</span>
                  <span className="mt-1 line-clamp-2 text-caption text-ink-2" lang="en">“{s.prompt}”</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
        <div className="mt-12 flex flex-col items-start gap-4 rounded-[var(--radius-lg)] border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-h4">{d.studio.readyTitle}</p>
            <p className="mt-1 text-body-sm text-ink-2">{d.studio.readyBody}</p>
          </div>
          <PlayButton slug="rfun" name={rfun.name} status={rfun.status} devices={rfun.supportedDevices} verb={d.play.open} external variant="secondary" />
        </div>
      </section>
    </div>
  );
}
