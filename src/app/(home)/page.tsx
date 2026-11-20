import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { DeviceList } from "@/components/Badges";
import { IconArrow } from "@/components/icons";
import { PlayButton } from "@/components/PlayButton";
import { experienceLabel, isExternal, verbFor } from "@/components/product-view";
import { SectionHeader } from "@/components/ui";
import { RFUN_SAMPLES } from "@/content/rfun-samples";
import { ProductArt } from "@/components/ProductArt";
import { showcaseFor as showcase } from "@/content/showcase";
import { listCategoriesWithCounts, listFeatured, listProducts, listRecentlyAdded, type Product } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { localizeCategory, localizeProducts, phrase } from "@/i18n/catalog";
import type { Dict } from "@/i18n/dict/en";
import { getI18n, type I18n } from "@/i18n/server";

export const dynamic = "force-dynamic";

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Home, five sections with one job each:
 *  1. what the platform is: every kind of experience at a glance (the shelf);
 *  2. multiplayer: the flagship arena;
 *  3. game discovery: games that play right here, and the categories;
 *  4. creative tools: Rfun Studio, presented, not rebuilt;
 *  5. what is new here.
 */
export default async function HomePage() {
  const db = await getDb();
  const i18n = await getI18n();
  const { d, t, n, date, locale } = i18n;
  const [featuredEn, allEn, categoriesEn, recentEn] = await Promise.all([listFeatured(db), listProducts(db), listCategoriesWithCounts(db), listRecentlyAdded(db, 5)]);
  const [featured, all, recent] = [localizeProducts(featuredEn, locale), localizeProducts(allEn, locale), localizeProducts(recentEn, locale)];
  const categories = categoriesEn.map((c) => localizeCategory(c, locale));
  const live = all.filter((p) => p.status === "active");
  const shelf = featured.slice(0, 4);
  const multiplayer = live.find((p) => p.type === "game" && p.categories.includes("multiplayer") && p.screenshots.length >= 3);
  const playHere = live.filter((p) => p.type === "game" && !isExternal(p));
  const rfun = all.find((p) => p.slug === "rfun");
  const gameCategories = categories.filter((c) => c.slug !== "ai-creativity");
  // "Latest" marks the most recent drop only; if everything were marked new, nothing would be.
  const latestDay = recent[0] ? day(new Date(recent[0].createdAt)) : null;

  return (
    <>
      {/* 1 · Everything at a glance */}
      <section className="page pb-[var(--section-y)] pt-12 md:pt-16" aria-labelledby="home-title">
        <div className="grid items-end gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="enter lg:col-span-7">
            <p className="eyebrow">{d.home.eyebrow}</p>
            <h1 id="home-title" className="mt-4 text-display">
              {d.home.titleLine1}
              <br />
              {d.home.titleLine2}
            </h1>
          </div>
          <div className="enter lg:col-span-5 lg:pb-2" style={{ "--d": "80ms" } as CSSProperties}>
            <p className="max-w-[30rem] text-body-lg text-ink-2">
              {d.home.lead}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/games" className="btn btn-primary">
                {d.common.browseGames}
              </Link>
              {rfun && (
                <Link href="/rfun" className="btn btn-secondary">
                  {d.home.discoverStudio}
                </Link>
              )}
            </div>
          </div>
        </div>

        {shelf.length > 0 && (
          <ul className="shelf mt-12 lg:mt-14" aria-label={t(d.home.shelfLabel)}>
            {shelf.map((p, i) => {
              const s = showcase(p);
              const ar = s.art.width / s.art.height;
              return (
                <li key={p.slug} className="enter group" style={{ "--ar": ar.toFixed(4), "--d": `${120 + i * 70}ms` } as CSSProperties}>
                  <Link href={`/games/${p.slug}`} className="block focus-visible:outline-none" aria-label={`${p.name}, ${experienceLabel(p, d)}`}>
                    <span
                      className="media block shadow-[var(--shadow-media)] transition-[transform,box-shadow] duration-[var(--dur)] ease-[var(--ease-out)] group-hover:-translate-y-1 group-focus-within:-translate-y-1 group-focus-within:ring-2 group-focus-within:ring-accent group-focus-within:ring-offset-2 group-focus-within:ring-offset-bg"
                      style={{ aspectRatio: ar.toFixed(4), background: s.tint }}
                    >
                      <Image src={s.art.src} alt={s.art.alt} fill priority={i < 2} sizes="(min-width:1024px) 32vw, 70vw" className="media-zoom object-cover" />
                      {s.art.label && <span className="media-tag absolute start-3 top-3">{phrase(locale, s.art.label)}</span>}
                    </span>
                    <span className="mt-3 block truncate text-h4 transition-colors group-hover:text-accent">{p.name}</span>
                    <span className="block truncate text-caption text-ink-2">
                      {experienceLabel(p, d)} · {isExternal(p) ? d.home.ownSite : d.home.playsHere}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-2 text-body-sm">
          <Fact k={d.home.liveNow} v={n(d.common.titles, live.length)} />
          <Fact k={d.home.install} v={d.home.nothing} />
          <Fact k={d.common.playsOn} v={d.home.playsOnValue} />
          <Fact k={d.common.account} v={d.home.accountValue} />
        </dl>
      </section>

      {/* 2 · Multiplayer */}
      {multiplayer && <MultiplayerSpread p={multiplayer} i18n={i18n} />}

      {/* 3 · Games that play right here */}
      {playHere.length > 0 && (
        <section className="page section" aria-labelledby="here-title">
          <SectionHeader
            id="here-title"
            eyebrow={d.home.quickEyebrow}
            title={d.home.quickTitle}
            lead={t(d.home.quickLead)}
            link={{ href: "/games", label: d.common.allGames }}
          />
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {playHere.map((p) => (
              <QuickGame key={p.slug} p={p} d={d} />
            ))}
          </div>
          {gameCategories.length > 0 && (
            <nav className="mt-10 flex flex-wrap items-center gap-2" aria-label={d.home.categoriesLabel}>
              <span className="me-2 text-label text-ink-2">{d.home.browseByCategory}</span>
              {gameCategories.map((c) => (
                <Link key={c.slug} href={`/games?category=${c.slug}`} className="filter">
                  {c.name} <span className="count">{c.count}</span>
                </Link>
              ))}
            </nav>
          )}
        </section>
      )}

      {/* 4 · Creative tools */}
      {rfun && <RfunBand rfun={rfun} d={d} />}

      {/* 5 · New here */}
      {recent.length > 0 && (
        <section className="page section" aria-labelledby="new-title">
          <SectionHeader id="new-title" eyebrow={d.home.releaseLog} title={t(d.home.newOn)} link={{ href: "/games", label: d.common.fullCatalog }} />
          <ol className="mt-8 border-t border-line">
            {recent.map((p) => {
              const added = new Date(p.createdAt);
              const isLatest = day(added) === latestDay && recent.some((r) => day(new Date(r.createdAt)) !== latestDay);
              return (
                <li key={p.slug} className="border-b border-line">
                  <Link href={`/games/${p.slug}`} className="group grid min-h-20 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 py-3 md:grid-cols-[7.5rem_auto_minmax(0,15rem)_minmax(0,1fr)_auto] md:gap-6">
                    <time dateTime={added.toISOString()} className="hidden text-body-sm tabular-nums text-ink-2 md:block">
                      {date(added)}
                    </time>
                    <span className="media relative block aspect-[4/3] w-16 rounded-[var(--radius-sm)] md:w-20" style={{ background: showcase(p).tint }}>
                      <Image src={showcase(p).art.src} alt="" fill sizes="80px" className="object-cover" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-h4 transition-colors group-hover:text-accent">{p.name}</span>
                        {isLatest && <span className="rounded-full bg-warm-soft px-2 py-0.5 text-[0.72rem] font-semibold text-warm-ink">{d.home.latest}</span>}
                      </span>
                      <span className="block truncate text-caption text-ink-2">{experienceLabel(p, d)}</span>
                      {/* On its own line on phones, so a longer language never cuts the date off. */}
                      <span className="block text-caption text-ink-2 md:hidden">{t(d.home.added, { date: date(added) })}</span>
                    </span>
                    <span className="hidden truncate text-body-sm text-ink-2 md:block">{p.tagline}</span>
                    <IconArrow size={18} className="text-ink-3 transition-transform duration-[var(--dur)] group-hover:translate-x-1 group-hover:text-accent rtl:group-hover:-translate-x-1" />
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-ink-2">{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
}

function MultiplayerSpread({ p, i18n }: { p: Product; i18n: I18n }) {
  const { d, t } = i18n;
  const [lead, ...more] = p.screenshots;
  return (
    <section className="border-y border-line bg-surface" aria-labelledby="mp-title">
      <div className="page section grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="order-2 lg:order-1 lg:col-span-7">
          {lead && (
            <figure className="group">
              <div className="media aspect-[16/9] shadow-[var(--shadow-media)]">
                <Image src={lead.src} alt={lead.alt} fill sizes="(min-width:1024px) 56vw, 100vw" className="media-zoom object-cover" />
                {lead.caption && <figcaption className="media-tag absolute bottom-3 start-3">{lead.caption}</figcaption>}
              </div>
            </figure>
          )}
          <div className="mt-4 grid grid-cols-3 gap-3 md:gap-4">
            {more.slice(0, 3).map((s) => (
              <figure key={s.src} className="group">
                <div className="media aspect-[16/10] rounded-[var(--radius-md)]">
                  <Image src={s.src} alt={s.alt} fill sizes="(min-width:1024px) 18vw, 32vw" className="media-zoom object-cover" />
                </div>
                {s.caption && <figcaption className="mt-2 truncate text-caption text-ink-2">{s.caption}</figcaption>}
              </figure>
            ))}
          </div>
          {p.mediaNote && <p className="mt-3 text-caption text-ink-2">{p.mediaNote}</p>}
        </div>
        <div className="order-1 flex flex-col lg:order-2 lg:col-span-5 lg:pt-2">
          <p className="eyebrow">{t(d.home.multiplayerEyebrow, { name: p.name })}</p>
          <h2 id="mp-title" className="mt-2 text-h2">
            {p.featuredHeadline || p.name}
          </h2>
          <p className="mt-4 text-body-lg text-ink-2">{p.featuredBlurb || p.tagline}</p>
          <ul className="mt-7 divide-y divide-line border-y border-line">
            {p.highlights.slice(0, 4).map((h) => (
              <li key={h} className="py-3 text-body-sm">
                {h}
              </li>
            ))}
          </ul>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-body-sm">
            {p.players && (
              <div>
                <dt className="text-ink-2">{d.common.players}</dt>
                <dd className="mt-0.5 font-semibold">{p.players}</dd>
              </div>
            )}
            <div>
              <dt className="text-ink-2">{d.common.playsOn}</dt>
              <dd className="mt-1">
                <DeviceList devices={p.supportedDevices} />
              </dd>
            </div>
          </dl>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <PlayButton slug={p.slug} name={p.name} status={p.status} devices={p.supportedDevices} external={isExternal(p)} />
            <Link href={`/games/${p.slug}`} className="btn btn-text">
              {d.home.modesAndControls} <IconArrow size={16} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function QuickGame({ p, d }: { p: Product; d: Dict }) {
  return (
    <article className="group card card-interactive relative flex flex-col overflow-hidden" aria-labelledby={`qg-${p.slug}`} data-testid={`quick-${p.slug}`}>
      <ProductArt p={p} className="aspect-[5/4]" inset={86} />
      <div className="flex flex-1 flex-col p-5">
        <p className="text-label text-ink-2">{experienceLabel(p, d)}</p>
        <h3 id={`qg-${p.slug}`} className="mt-1 text-h3">
          <Link href={`/games/${p.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-focus-within:underline group-focus-within:decoration-accent group-focus-within:underline-offset-4">
            {p.name}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-body-sm text-ink-2">{p.tagline}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="flex items-center gap-2 text-caption text-ink-2">
            <DeviceList devices={p.supportedDevices} compact />
            {p.players}
          </span>
          <span className="relative z-10">
            <PlayButton slug={p.slug} name="" status={p.status} devices={p.supportedDevices} verb={verbFor(p, d)} size="sm" variant="soft" />
          </span>
        </div>
      </div>
    </article>
  );
}

function RfunBand({ rfun, d }: { rfun: Product; d: Dict }) {
  const picks = ["rfun-fox", "rfun-paper-valley", "rfun-clay-harbor", "rfun-freediver"]
    .map((id) => RFUN_SAMPLES.find((s) => s.src.includes(id)))
    .filter((s): s is NonNullable<typeof s> => !!s);
  return (
    <section className="border-y border-line bg-surface" aria-labelledby="rfun-title">
      <div className="page section grid items-center gap-12 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <p className="eyebrow">{d.home.studioEyebrow}</p>
          <h2 id="rfun-title" className="mt-2 text-h2">
            {d.home.studioTitle}
          </h2>
          <p className="mt-4 max-w-md text-body-lg text-ink-2">{rfun.tagline}</p>
          <ul className="mt-7 divide-y divide-line border-y border-line">
            {rfun.highlights.slice(0, 3).map((h) => (
              <li key={h} className="py-3 text-body-sm">
                {h}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <PlayButton slug="rfun" name={rfun.name} status={rfun.status} devices={rfun.supportedDevices} verb={d.play.open} external />
            <Link href="/rfun" className="btn btn-text">
              {d.home.aboutStudio} <IconArrow size={16} />
            </Link>
          </div>
          <p className="mt-4 text-caption text-ink-2">{d.home.studioOpensOwnSite}</p>
        </div>
        <div className="lg:col-span-7">
          <div className="grid grid-cols-6 gap-3 md:gap-4">
            {picks.map((s, i) => (
              <figure key={s.src} className={`group ${i === 0 ? "col-span-6 md:col-span-4" : i === 1 ? "col-span-2" : "col-span-2 md:col-span-3"}`}>
                <div className={`media ${i === 0 ? "aspect-[16/10]" : i === 1 ? "aspect-square md:aspect-auto md:h-full" : "aspect-square md:aspect-[16/10]"}`}>
                  <Image src={s.src} alt={s.alt} fill sizes={i === 0 ? "(min-width:1024px) 38vw, 100vw" : "(min-width:1024px) 19vw, 50vw"} placeholder="blur" blurDataURL={s.blurDataURL} className="media-zoom object-cover" />
                </div>
              </figure>
            ))}
          </div>
          <p className="mt-3 text-caption text-ink-2">{d.home.studioSamplesNote}</p>
        </div>
      </div>
    </section>
  );
}
