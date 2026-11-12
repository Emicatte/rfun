import Image from "next/image";
import Link from "next/link";
import { DeviceList, StatusBadge } from "@/components/Badges";
import { FeaturedHero } from "@/components/FeaturedHero";
import { HoverVideo } from "@/components/HoverVideo";
import { IconArrow } from "@/components/icons";
import { PlayButton } from "@/components/PlayButton";
import { formatDate, kindLabel, toFeatured, verbFor } from "@/components/product-view";
import { RFUN_LABEL, RFUN_SAMPLES } from "@/content/rfun-samples";
import { listCategoriesWithCounts, listFeatured, listProducts, listRecentlyAdded, type Product } from "@/server/catalog/service";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const db = await getDb();
  const [featured, all, categories, recent] = await Promise.all([
    listFeatured(db),
    listProducts(db),
    listCategoriesWithCounts(db),
    listRecentlyAdded(db),
  ]);
  const names = new Map(categories.map((c) => [c.slug, c.name]));
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  const games = all.filter((p) => p.type === "game" && p.status === "active");
  const rfun = bySlug.get("rfun");

  return (
    <>
      {featured.length > 0 && <FeaturedHero items={featured.map((p) => toFeatured(p, names))} />}

      <section className="shell pt-20 md:pt-28" aria-labelledby="exp-title">
        <SectionHead id="exp-title" kicker={`${all.length} ${all.length === 1 ? "title" : "titles"} live`} title="Featured experiences" link={{ href: "/games", label: "See the catalog" }} />
        <div className="mt-8 grid gap-4 md:grid-cols-12 md:grid-rows-[repeat(2,minmax(0,1fr))] md:gap-5 lg:h-[680px]">
          {featured.map((p, i) => (
            <BentoTile key={p.slug} p={p} names={names} big={i === 0} />
          ))}
        </div>
      </section>

      {games.length > 0 && (
        <section className="mt-24 border-y border-white/[0.07] bg-ink-1 md:mt-32" aria-labelledby="play-title">
          <div className="shell grid gap-10 py-16 md:py-20 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] lg:gap-16">
            <div>
              <h2 id="play-title" className="text-[clamp(2rem,4vw,3.25rem)] font-extrabold">
                Play now.
                <br />
                <span className="text-mute">Nothing to install.</span>
              </h2>
              <p className="mt-5 max-w-sm text-mute">
                These run in your browser. Each one says which devices it supports, so you never land in a game your screen can&apos;t play.
              </p>
            </div>
            <ol className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {games.map((p, i) => (
                <li key={p.slug} className="group grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 py-5 sm:grid-cols-[2.5rem_9rem_minmax(0,1fr)_auto] sm:gap-6">
                  <span className="hidden font-[family-name:var(--font-display)] text-sm font-bold text-faint sm:block">{String(i + 1).padStart(2, "0")}</span>
                  <Link href={`/games/${p.slug}`} className="relative block aspect-[16/10] w-28 overflow-hidden rounded-xl sm:w-36" tabIndex={-1} aria-hidden="true">
                    <Image src={p.thumbnail.src} alt="" fill sizes="144px" className="tile-media object-cover" />
                  </Link>
                  <div className="min-w-0">
                    <Link href={`/games/${p.slug}`} className="font-[family-name:var(--font-display)] text-lg font-bold hover:text-volt">
                      {p.name}
                    </Link>
                    <p className="mt-1 line-clamp-2 text-sm text-mute">{p.tagline}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
                      <DeviceList devices={p.supportedDevices} compact />
                      {p.players && <span>{p.players}</span>}
                      <span>{p.authenticationRequired ? "Account needed" : "No account needed"}</span>
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <PlayButton slug={p.slug} name="" status={p.status} devices={p.supportedDevices} verb="Play" size="sm" />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {rfun && <RfunBand rfun={rfun} />}

      <section className="shell mt-24 md:mt-32" aria-labelledby="cat-title">
        <SectionHead id="cat-title" kicker="Browse" title="Explore categories" />
        <ul className="mt-8 border-t border-white/10">
          {categories.map((c) => {
            const inCat = all.filter((p) => p.categories.includes(c.slug)).slice(0, 3);
            return (
              <li key={c.slug} className="border-b border-white/10">
                <Link
                  href={`/games?category=${c.slug}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-5 transition-colors md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] md:py-6"
                >
                  <span className="font-[family-name:var(--font-display)] text-[clamp(1.6rem,3.6vw,2.9rem)] font-bold tracking-[-0.03em] transition-colors group-hover:text-volt">
                    {c.name}
                  </span>
                  <span className="hidden items-center gap-3 md:flex">
                    <span className="flex -space-x-3">
                      {inCat.map((p) => (
                        <span key={p.slug} className="relative inline-block size-12 overflow-hidden rounded-full border-2 border-ink-0">
                          <Image src={p.thumbnail.src} alt="" fill sizes="48px" className="object-cover" />
                        </span>
                      ))}
                    </span>
                    <span className="text-sm text-mute">{c.description}</span>
                  </span>
                  <span className="flex items-center gap-3 text-sm text-mute">
                    {c.count} {c.count === 1 ? "title" : "titles"}
                    <IconArrow className="transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="shell mt-24 md:mt-32" aria-labelledby="new-title">
        <SectionHead id="new-title" kicker="Release log" title="Recently added" />
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {recent.map((p) => (
            <li key={p.slug}>
              <Link href={`/games/${p.slug}`} className="group flex h-full items-center gap-4 rounded-[var(--radius-tile)] border border-white/[0.08] bg-ink-1 p-3 hover:border-white/25">
                <span className="relative aspect-square w-20 shrink-0 overflow-hidden rounded-xl">
                  <Image src={p.thumbnail.src} alt="" fill sizes="80px" className="tile-media object-cover" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs text-mute">{p.releasedAt ? formatDate(p.releasedAt) : "Release date not listed"}</span>
                  <span className="mt-1 block truncate font-semibold">{p.name}</span>
                  <span className="block truncate text-sm text-mute">{kindLabel(p, names)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function SectionHead({ id, kicker, title, link }: { id: string; kicker: string; title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-mute">{kicker}</p>
        <h2 id={id} className="mt-2 text-[clamp(1.9rem,3.6vw,3rem)] font-extrabold">
          {title}
        </h2>
      </div>
      {link && (
        <Link href={link.href} className="btn btn-quiet text-sm">
          {link.label} <IconArrow size={16} />
        </Link>
      )}
    </div>
  );
}

function BentoTile({ p, names, big }: { p: Product; names: Map<string, string>; big: boolean }) {
  const media = p.cover ?? p.thumbnail;
  const span = big ? "md:col-span-7 md:row-span-2" : "md:col-span-5";
  const isRfun = p.slug === "rfun";
  return (
    <article className={`group relative isolate min-h-[320px] overflow-hidden rounded-[var(--radius-tile)] bg-ink-2 ${span}`}>
      {isRfun ? (
        <div className="absolute inset-0 grid grid-cols-3 gap-1" aria-hidden="true">
          {RFUN_SAMPLES.filter((s) => s.height > s.width).slice(0, 3).map((s) => (
            <span key={s.src} className="relative overflow-hidden">
              <Image src={s.src} alt="" fill sizes="(min-width:768px) 14vw, 33vw" className="tile-media object-cover" />
            </span>
          ))}
        </div>
      ) : (
        <>
          <Image src={media.src} alt={media.alt} fill sizes={big ? "(min-width:768px) 58vw, 100vw" : "(min-width:768px) 42vw, 100vw"} className="tile-media object-cover" />
          {p.previewVideo && <HoverVideo src={p.previewVideo.src} poster={p.previewVideo.poster} alt={media.alt} className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-within:opacity-100" />}
        </>
      )}
      <div className="scrim-b absolute inset-0" aria-hidden="true" />
      <div className="relative flex h-full flex-col justify-end p-5 md:p-7">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
          <StatusBadge status={p.status} />
          <span>{kindLabel(p, names)}</span>
        </div>
        <h3 className={`mt-3 font-extrabold ${big ? "text-[clamp(2rem,4vw,3.4rem)]" : "text-2xl md:text-3xl"}`}>
          <Link href={`/games/${p.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {p.name}
          </Link>
        </h3>
        <p className={`mt-2 max-w-xl text-paper/80 ${big ? "md:text-lg" : "text-sm md:text-base"}`}>{p.tagline}</p>
        {big && p.highlights.length > 0 && (
          <ul className="mt-5 hidden flex-wrap gap-2 md:flex">
            {p.highlights.slice(0, 3).map((h) => (
              <li key={h} className="rounded-full bg-ink-0/60 px-3 py-1.5 text-xs text-paper/85 backdrop-blur">
                {h.split(":")[0]}
              </li>
            ))}
          </ul>
        )}
        <div className="relative z-10 mt-5 flex flex-wrap items-center gap-3">
          <PlayButton slug={p.slug} name="" status={p.status} devices={p.supportedDevices} verb={verbFor(p)} size="sm" />
          <DeviceList devices={p.supportedDevices} compact />
        </div>
      </div>
      <p className="media-label absolute right-3 top-3 max-w-[14rem] text-right opacity-0 transition-opacity group-hover:opacity-100">
        {isRfun ? "Samples generated by the Rfun team" : (p.cover?.caption ?? p.thumbnail.caption ?? "")}
      </p>
    </article>
  );
}

function RfunBand({ rfun }: { rfun: Product }) {
  const picks = ["rfun-fox", "hero-portrait", "rfun-clay-harbor", "rfun-gelato", "rfun-desert-road", "rfun-dancer"]
    .map((id) => RFUN_SAMPLES.find((s) => s.src.includes(id)))
    .filter((s): s is NonNullable<typeof s> => !!s);
  return (
    <section className="mt-24 overflow-hidden md:mt-32" aria-labelledby="rfun-title">
      <div className="shell grid items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28">
          <p className="text-sm font-semibold text-mute">Create with AI</p>
          <h2 id="rfun-title" className="mt-2 text-[clamp(2.2rem,4.6vw,4rem)] font-extrabold">
            Rfun makes the picture in your head.
          </h2>
          <p className="mt-5 max-w-md text-lg text-paper/80">{rfun.tagline}</p>
          <ul className="mt-8 space-y-3 border-t border-white/10 pt-6">
            {rfun.highlights.slice(0, 4).map((h) => (
              <li key={h} className="flex gap-3 text-paper/85">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-volt" aria-hidden="true" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <PlayButton slug="rfun" name="Rfun" status={rfun.status} devices={rfun.supportedDevices} verb="Open" />
            <Link href="/rfun" className="btn btn-ghost">
              See what it makes
            </Link>
          </div>
          <p className="meta mt-6 max-w-md">Rfun opens in its own site and uses its own account. Every image here was generated with it.</p>
        </div>
        <div className="columns-2 gap-3 md:gap-4 [&>figure]:mb-3 md:[&>figure]:mb-4">
          {picks.map((s) => (
            <figure key={s.src} className="group relative break-inside-avoid overflow-hidden rounded-2xl bg-ink-2">
              <Image src={s.src} alt={s.alt} width={s.width} height={s.height} sizes="(min-width:1024px) 28vw, 50vw" placeholder={s.blurDataURL ? "blur" : "empty"} blurDataURL={s.blurDataURL} className="tile-media h-auto w-full" />
              <figcaption className="absolute inset-x-2 bottom-2">
                <span className="media-label block">
                  {RFUN_LABEL(s.model)}
                  <span className="mt-1 hidden text-paper/80 group-hover:line-clamp-3">“{s.prompt}”</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
