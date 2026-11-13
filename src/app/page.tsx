import Image from "next/image";
import Link from "next/link";
import { DeviceList } from "@/components/Badges";
import { FeaturedPanel } from "@/components/FeaturedHero";
import { IconArrow, IconExternal } from "@/components/icons";
import { PlayButton } from "@/components/PlayButton";
import { experienceLabel, formatDate, isExternal, toFeatured, verbFor } from "@/components/product-view";
import { SectionHeader } from "@/components/ui";
import { RFUN_LABEL, RFUN_SAMPLES } from "@/content/rfun-samples";
import { listCategoriesWithCounts, listFeatured, listProducts, listRecentlyAdded, type Product } from "@/server/catalog/service";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

type Way = { key: string; title: string; lead: string; href: string; products: Product[]; media: { src: string; alt: string } };

export default async function HomePage() {
  const db = await getDb();
  const [featured, all, categories, recent] = await Promise.all([listFeatured(db), listProducts(db), listCategoriesWithCounts(db), listRecentlyAdded(db, 4)]);
  const live = all.filter((p) => p.status === "active");
  const multiplayer = live.filter((p) => p.type === "game" && p.categories.includes("multiplayer"));
  const browserGames = live.filter((p) => p.type === "game" && !p.categories.includes("multiplayer"));
  const tools = live.filter((p) => p.type === "ai-tool");
  const rfun = all.find((p) => p.slug === "rfun");
  const spotlight = multiplayer.find((p) => p.screenshots.length >= 3);

  // Three ways in: the distinction people navigate by. Only groups that have live titles appear.
  const ways: Way[] = [
    {
      key: "multiplayer",
      title: "Play with others",
      lead: "Real-time matches with friends and other players, straight from the browser.",
      href: "/games?category=multiplayer",
      products: multiplayer,
      media: pickMedia(multiplayer[0], 1),
    },
    {
      key: "browser",
      title: "Quick games",
      lead: "Start in a second on any screen. Nothing to install, no account.",
      href: "/games?category=arcade",
      products: browserGames,
      media: pickMedia(browserGames[0]),
    },
    {
      key: "create",
      title: "Create with AI",
      lead: "Turn a prompt into images and short video, then refine them in plain words.",
      href: "/rfun",
      products: tools,
      media: RFUN_SAMPLES.find((s) => s.src.includes("rfun-fox")) ?? { src: tools[0]?.thumbnail.src ?? "", alt: tools[0]?.thumbnail.alt ?? "" },
    },
  ].filter((w) => w.products.length > 0 && w.media.src);

  return (
    <>
      {/* 1 · What this is, and one real product to start with */}
      <section className="page grid items-center gap-10 pb-[var(--section-y)] pt-10 md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-14" aria-labelledby="home-title">
        <div className="enter">
          <p className="eyebrow">Browser games · Multiplayer · AI creation</p>
          <h1 id="home-title" className="mt-4 text-display font-display text-wrap">
            Play together.
            <br />
            Create anything.
          </h1>
          <p className="mt-5 max-w-[34rem] text-body-lg text-ink-2">
            {process.env.NEXT_PUBLIC_BRAND_NAME || "RWorld"} brings browser games, multiplayer arenas and the Rfun AI studio into one place. Everything runs in your browser.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/games" className="btn btn-primary">
              Browse all titles
            </Link>
            {rfun && (
              <Link href="/rfun" className="btn btn-secondary">
                Discover Rfun
              </Link>
            )}
          </div>
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-5">
            <Fact k="Live now" v={`${live.length} ${live.length === 1 ? "title" : "titles"}`} />
            <Fact k="Install" v="Nothing" />
            <Fact k="Plays on" v="Any browser" />
          </dl>
        </div>
        {featured.length > 0 && (
          <div>
            <FeaturedPanel items={featured.map(toFeatured)} />
          </div>
        )}
      </section>

      {/* 2 · Three ways in */}
      {ways.length > 0 && (
        <section className="border-y border-line bg-surface" aria-labelledby="ways-title">
          <div className="page section">
            <SectionHeader id="ways-title" eyebrow="Start here" title="Choose how you want to play" link={{ href: "/games", label: "All titles" }} />
            <div className={`mt-10 grid gap-6 ${ways.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
              {ways.map((w) => (
                <article key={w.key} className="group flex flex-col" aria-labelledby={`way-${w.key}`}>
                  <Link href={w.href} className="media block aspect-[4/3] rounded-[var(--radius-lg)]" tabIndex={-1} aria-hidden="true">
                    <Image src={w.media.src} alt="" fill sizes="(min-width:768px) 31vw, 100vw" className="media-zoom object-cover" />
                  </Link>
                  <h3 id={`way-${w.key}`} className="mt-5 text-h3">
                    <Link href={w.href} className="hover:text-accent">
                      {w.title}
                    </Link>
                  </h3>
                  <p className="mt-2 text-body-sm text-ink-2">{w.lead}</p>
                  <ul className="mt-5 divide-y divide-line border-y border-line">
                    {w.products.map((p) => (
                      <li key={p.slug} className="flex min-h-14 items-center justify-between gap-3 py-2">
                        <Link href={`/games/${p.slug}`} className="min-w-0 hover:text-accent">
                          <span className="block truncate text-body font-semibold">{p.name}</span>
                          <span className="flex items-center gap-2 text-caption text-ink-2">
                            <DeviceList devices={p.supportedDevices} compact />
                            {isExternal(p) ? "Opens its own site" : "Plays here"}
                          </span>
                        </Link>
                        <PlayButton slug={p.slug} name="" status={p.status} devices={p.supportedDevices} verb={verbFor(p)} size="sm" variant="secondary" external={isExternal(p)} />
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 3 · Spotlight: the multiplayer flagship, on its own dark stage */}
      {spotlight && (
        <section className="page section" aria-labelledby="spot-title">
          <div className="on-media overflow-hidden rounded-[var(--radius-xl)] bg-media">
            <div className="grid gap-10 p-6 md:p-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] lg:gap-14 lg:p-12">
              <div className="flex flex-col justify-center">
                <SectionHeader id="spot-title" eyebrow={`${experienceLabel(spotlight)} · in the spotlight`} title={spotlight.name} lead={spotlight.tagline} tone="media" />
                <ul className="mt-8 space-y-3 text-body-sm text-on-media">
                  {spotlight.highlights.slice(0, 4).map((h) => (
                    <li key={h} className="flex gap-3">
                      <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                      {h}
                    </li>
                  ))}
                </ul>
                <div className="mt-10 flex flex-wrap items-center gap-3">
                  <PlayButton slug={spotlight.slug} name={spotlight.name} status={spotlight.status} devices={spotlight.supportedDevices} variant="on-media" external={isExternal(spotlight)} />
                  <Link href={`/games/${spotlight.slug}`} className="btn btn-text text-on-media hover:text-white">
                    Modes, controls and details <IconArrow size={16} />
                  </Link>
                </div>
              </div>
              <div>
                <div className="grid grid-cols-2 gap-3">
                  {spotlight.screenshots.slice(0, 3).map((s, i) => (
                    <figure key={s.src} className={`group relative overflow-hidden rounded-[var(--radius-md)] bg-media-2 ${i === 0 ? "col-span-2" : ""}`}>
                      <span className={`relative block ${i === 0 ? "aspect-[16/8]" : "aspect-[16/10]"}`}>
                        <Image src={s.src} alt={s.alt} fill sizes={i === 0 ? "(min-width:1024px) 50vw, 100vw" : "(min-width:1024px) 25vw, 50vw"} className="media-zoom object-cover" />
                      </span>
                      {s.caption && <figcaption className="media-tag absolute bottom-2 left-2">{s.caption}</figcaption>}
                    </figure>
                  ))}
                </div>
                {spotlight.mediaNote && <p className="mt-3 text-caption text-on-media-2">{spotlight.mediaNote}</p>}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4 · Rfun: an independent product, presented, not rebuilt */}
      {rfun && <RfunBand rfun={rfun} />}

      {/* 5 · Browse */}
      <section className="page section grid gap-14 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-20" aria-label="Browse">
        <div>
          <SectionHeader id="cat-title" eyebrow="Browse" title="By category" />
          <ul className="mt-8 border-t border-line">
            {categories.map((c) => (
              <li key={c.slug} className="border-b border-line">
                <Link href={`/games?category=${c.slug}`} className="group flex min-h-16 items-center gap-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-h4 transition-colors group-hover:text-accent">{c.name}</span>
                    <span className="block truncate text-body-sm text-ink-2">{c.description}</span>
                  </span>
                  <span className="text-body-sm tabular-nums text-ink-2">
                    {c.count} {c.count === 1 ? "title" : "titles"}
                  </span>
                  <IconArrow size={16} className="text-ink-2 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <SectionHeader id="new-title" eyebrow="Release log" title="Recently added" />
          <ol className="mt-8 space-y-3">
            {recent.map((p) => (
              <li key={p.slug}>
                <Link href={`/games/${p.slug}`} className="group card card-interactive flex items-center gap-4 p-3">
                  <span className="media relative aspect-[4/3] w-24 shrink-0 rounded-[var(--radius-sm)]">
                    <Image src={p.thumbnail.src} alt="" fill sizes="96px" className="object-cover" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-caption text-ink-2">{p.releasedAt ? formatDate(p.releasedAt) : "Release date not listed"}</span>
                    <span className="mt-0.5 block truncate text-body font-semibold group-hover:text-accent">{p.name}</span>
                    <span className="block truncate text-caption text-ink-2">{experienceLabel(p)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

function pickMedia(p: Product | undefined, screenshotIndex?: number) {
  if (!p) return { src: "", alt: "" };
  const s = screenshotIndex !== undefined ? p.screenshots[screenshotIndex] : undefined;
  return s ? { src: s.src, alt: s.alt } : { src: (p.cover ?? p.thumbnail).src, alt: (p.cover ?? p.thumbnail).alt };
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-caption text-ink-2">{k}</dt>
      <dd className="mt-0.5 text-body font-semibold">{v}</dd>
    </div>
  );
}

function RfunBand({ rfun }: { rfun: Product }) {
  const picks = ["hero-portrait", "rfun-paper-valley", "rfun-clay-harbor", "rfun-gelato", "rfun-freediver"]
    .map((id) => RFUN_SAMPLES.find((s) => s.src.includes(id)))
    .filter((s): s is NonNullable<typeof s> => !!s);
  const [first, ...rest] = picks;
  return (
    <section className="border-y border-line bg-surface" aria-labelledby="rfun-title">
      <div className="page section grid items-center gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
        <div>
          <p className="eyebrow">Creative tool · an independent product</p>
          <h2 id="rfun-title" className="mt-2 text-h2">
            Rfun makes the picture in your head.
          </h2>
          <p className="mt-4 max-w-md text-body-lg text-ink-2">{rfun.tagline}</p>
          <ul className="mt-6 space-y-2.5 text-body-sm">
            {rfun.highlights.slice(0, 3).map((h) => (
              <li key={h} className="flex gap-3">
                <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                {h}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <PlayButton slug="rfun" name="Rfun" status={rfun.status} devices={rfun.supportedDevices} verb="Open" external />
            <Link href="/rfun" className="btn btn-text">
              About Rfun <IconArrow size={16} />
            </Link>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-caption text-ink-2">
            <IconExternal size={14} /> Opens on Rfun&apos;s own site, with its own account.
          </p>
        </div>
        {first && (
          <div className="grid grid-cols-3 grid-rows-2 gap-3">
            <figure className="group media col-span-2 row-span-2 rounded-[var(--radius-lg)]">
              <Image src={first.src} alt={first.alt} fill sizes="(min-width:1024px) 36vw, 66vw" placeholder={first.blurDataURL ? "blur" : "empty"} blurDataURL={first.blurDataURL} className="media-zoom object-cover" />
              <figcaption className="media-tag absolute bottom-2 left-2 right-2">{RFUN_LABEL(first.model)}</figcaption>
            </figure>
            {rest.slice(0, 2).map((s) => (
              <figure key={s.src} className="group media aspect-square rounded-[var(--radius-lg)]">
                <Image src={s.src} alt={s.alt} fill sizes="(min-width:1024px) 18vw, 33vw" placeholder={s.blurDataURL ? "blur" : "empty"} blurDataURL={s.blurDataURL} className="media-zoom object-cover" />
                <figcaption className="sr-only">{RFUN_LABEL(s.model)}</figcaption>
              </figure>
            ))}
            <p className="col-span-3 text-caption text-ink-2">Samples generated by the Rfun team; model and prompt are listed on the Rfun page.</p>
          </div>
        )}
      </div>
    </section>
  );
}
