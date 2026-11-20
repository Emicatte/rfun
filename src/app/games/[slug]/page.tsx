import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/Badges";
import { HoverVideo } from "@/components/HoverVideo";
import { IconLock } from "@/components/icons";
import { PlayButton } from "@/components/PlayButton";
import { ProductCard } from "@/components/ProductCard";
import { categoryList, deviceNames, experienceLabel, isExternal, verbFor } from "@/components/product-view";
import { localizeCategory, localizeProduct, localizeProducts } from "@/i18n/catalog";
import { formatList } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { SectionHeader } from "@/components/ui";
import { showcaseFor } from "@/content/showcase";
import { currentUser } from "@/server/auth/current";
import { getProduct, listCategoriesWithCounts, type Product, relatedProducts } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { rechargeProviderOrNull } from "@/server/recharge/providers";
import { Gallery } from "./Gallery";
import { RechargePanel } from "./RechargePanel";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [en, { d, locale }] = await Promise.all([getProduct(await getDb(), (await params).slug), getI18n()]);
  if (!en) return { title: d.meta.notFound };
  const p = localizeProduct(en, locale);
  return { title: p.name, description: p.tagline, openGraph: { images: [{ url: (p.cover ?? p.thumbnail).src }] } };
}


export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const db = await getDb();
  const en = await getProduct(db, slug);
  if (!en) notFound();
  const { d, t, date, locale } = await getI18n();
  const p = localizeProduct(en, locale);
  const [categoriesEn, relatedEn, user] = await Promise.all([listCategoriesWithCounts(db), relatedProducts(db, en), currentUser()]);
  const categories = categoriesEn.map((c) => localizeCategory(c, locale));
  const related = localizeProducts(relatedEn, locale);
  const NOT_SET = d.common.notSet;
  const names = new Map(categories.map((c) => [c.slug, c.name]));
  const provider = rechargeProviderOrNull();
  const packages = provider ? p.rechargePackages.filter((pkg) => !pkg.test || provider.isTest) : [];
  const desktopOnly = !p.supportedDevices.includes("mobile") && !p.supportedDevices.includes("tablet");
  const devices = formatList(deviceNames(p.supportedDevices, d.devices), locale);
  const external = isExternal(p);
  const cats = categoryList(p, names);

  return (
    <article>
      <nav aria-label={d.product.breadcrumb} className="page pt-6">
        <ol className="flex flex-wrap items-center gap-1.5 text-body-sm text-ink-2">
          <li>
            <Link href="/games" className="hover:text-ink">
              {d.common.catalog}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">
            {p.name}
          </li>
        </ol>
      </nav>

      {/* Hero: what it is and how to start, next to what it looks like */}
      <header className="page grid items-center gap-10 pb-[var(--section-y)] pt-6 lg:grid-cols-12 lg:gap-12">
        <div className="enter lg:col-span-5">
          <p className="eyebrow">
            {experienceLabel(p, d)}
            {cats && <span className="font-normal"> · {cats}</span>}
          </p>
          <h1 className="mt-3 text-h1">{p.name}</h1>
          <p className="mt-4 max-w-xl text-body-lg text-ink-2">{p.tagline}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <PlayButton slug={p.slug} name={p.name} status={p.status} devices={p.supportedDevices} verb={verbFor(p, d)} external={external} size="lg" />
            <StatusBadge status={p.status} />
          </div>
          {p.status === "active" && (
            <p className="mt-3 text-caption text-ink-2">
              {external ? t(d.product.opensSite, { name: p.name, host: hostOf(p.launchUrl) }) : t(d.product.playsHere)}
            </p>
          )}
          <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-6 sm:grid-cols-3">
            <Fact k={d.common.playsOn} v={desktopOnly ? d.product.computerOnly : devices} />
            <Fact k={d.common.players} v={p.players ?? (p.type === "game" ? NOT_SET : d.product.justYou)} />
            <Fact
              k={d.common.account}
              v={
                <span className="inline-flex items-center gap-1.5">
                  {p.authenticationRequired && <IconLock size={15} />}
                  {p.authenticationRequired ? (p.slug === "rfun" ? d.product.studioAccount : d.product.required) : d.product.notNeeded}
                </span>
              }
            />
          </dl>
        </div>
        <div className="enter lg:col-span-7" style={{ "--d": "90ms" } as React.CSSProperties}>
          <HeroMedia p={p} />
        </div>
      </header>

      <div className="border-y border-line bg-surface">
        <div className="page section grid gap-14 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-16">
          <div className="min-w-0 space-y-16 md:space-y-20">
            <section aria-labelledby="about">
              <h2 id="about" className="text-h2">
                {d.product.overview}
              </h2>
              <p className="mt-4 max-w-[68ch] text-body-lg text-ink">{p.description}</p>
              {p.highlights.length > 0 && (
                <>
                  <h3 className="mt-10 text-h4">{p.type === "game" ? d.product.insideGame : d.product.whatYouCanDo}</h3>
                  <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                    {p.highlights.map((h) => (
                      <li key={h} className="flex gap-3 border-t border-line pt-3 text-body-sm">
                        <span className="mt-[0.5em] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                        {h}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            {p.screenshots.length > 0 && (
              <section aria-labelledby="shots">
                <h2 id="shots" className="text-h2">
                  {p.type === "game" ? d.product.screenshots : d.product.madeWithIt}
                </h2>
                <Gallery items={p.screenshots} />
                {p.mediaNote && <p className="mt-4 text-caption text-ink-2">{p.mediaNote}</p>}
              </section>
            )}

            {p.controls.length > 0 && (
              <section aria-labelledby="controls">
                <h2 id="controls" className="text-h2">
                  {d.product.controls}
                </h2>
                <table className="table-plain mt-5 max-w-2xl">
                  <tbody>
                    {p.controls.map((c) => (
                      <tr key={c.input}>
                        <th scope="row" className="w-32 align-top sm:w-48">
                          <kbd className="inline-block rounded-[6px] border border-line-strong bg-surface-2 px-2 py-1 text-body-sm font-semibold text-ink">{c.input}</kbd>
                        </th>
                        <td className="text-ink">{c.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {packages.length > 0 && (
              <section aria-labelledby="recharge">
                <h2 id="recharge" className="text-h2">
                  {d.product.recharge}
                </h2>
                <RechargePanel productSlug={p.slug} packages={packages} signedIn={!!user} isTest={provider!.isTest} />
              </section>
            )}
          </div>

          <aside aria-labelledby="details" className="lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
            <div className="rounded-[var(--radius-lg)] border border-line bg-bg p-5">
              <h2 id="details" className="text-h4">
                {d.product.details}
              </h2>
              <dl className="mt-3 divide-y divide-line text-body-sm">
                <Row k={d.product.type} v={p.type === "ai-tool" ? d.kind.creativeTool : d.kind.game} />
                {cats && <Row k={d.product.categories} v={cats} />}
                <Row k={d.product.ageRating} v={p.ageRating ?? d.product.notRated} unset={!p.ageRating} />
                {p.contentNotes && <Row k={d.product.content} v={p.contentNotes} />}
                <Row k={d.product.runs} v={external ? t(d.product.runsOwnSite, { host: hostOf(p.launchUrl) }) : t(d.product.runsInside)} />
                <Row k={d.product.released} v={p.releasedAt ? date(p.releasedAt) : d.product.notListed} unset={!p.releasedAt} />
                <Row k={t(d.product.onSince)} v={date(new Date(p.createdAt))} />
                <Row k={d.product.developer} v={p.developer ?? NOT_SET} unset={!p.developer} />
              </dl>
              <h3 className="mt-6 text-label text-ink">
                {d.product.whoRunsIt}
              </h3>
              <dl className="mt-1 divide-y divide-line text-body-sm">
                <Row k={d.product.productOwner} v={p.operator.productOwner ?? NOT_SET} unset={!p.operator.productOwner} />
                <Row k={d.product.operatedBy} v={p.operator.serviceOperator ?? NOT_SET} unset={!p.operator.serviceOperator} />
                <Row k={d.product.sellerOfRecord} v={p.operator.merchantOfRecord ?? NOT_SET} unset={!p.operator.merchantOfRecord} />
                <Row k={d.product.availability} v={p.supportedCountries?.length ? p.supportedCountries.join(", ") : d.product.noCountries} unset={!p.supportedCountries?.length} />
              </dl>
              {p.commercialTermsUrl && (
                <a href={p.commercialTermsUrl} className="link mt-4 inline-flex text-body-sm" rel="noopener">
                  {t(d.product.commercialTerms, { name: p.name })}
                </a>
              )}
              <p className="mt-5 border-t border-line pt-4 text-body-sm text-ink-2">
                {t(d.product.problemsWith, { name: p.name })}{" "}
                <Link href="/support" className="link">
                  {d.product.contactSupport}
                </Link>
              </p>
            </div>
          </aside>
        </div>
      </div>

      {related.length > 0 && (
        <section className="page section" aria-labelledby="related">
          <SectionHeader id="related" eyebrow={d.product.keepExploring} title={d.product.moreToPlay} link={{ href: "/games", label: d.common.catalog }} />
          <ul className={`mt-8 grid gap-6 ${related.length <= 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
            {related.map((r) => (
              <li key={r.slug} className="flex">
                <ProductCard p={r} names={names} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** A clip if there is one; phone-shaped games as three screens on their tint; else the cover. */
function HeroMedia({ p }: { p: Product }) {
  const cover = p.cover ?? p.thumbnail;
  const phones = p.screenshots.filter((s) => (s.height ?? 0) > (s.width ?? 0));
  if (!p.previewVideo && phones.length >= 3) {
    const [a, b, c] = [phones[1]!, phones[0]!, phones[2]!];
    return (
      <figure className="relative flex aspect-[16/11] items-center justify-center overflow-hidden rounded-[var(--radius-xl)]" style={{ background: showcaseFor(p).tint }}>
        {[a, b, c].map((s, i) => (
          <span
            key={s.src}
            className={`relative block overflow-hidden rounded-[14px] shadow-[var(--shadow-media)] ${i === 1 ? "z-10 h-[86%]" : "h-[72%] opacity-95"} ${i === 0 ? "-me-[3%]" : i === 2 ? "-ms-[3%]" : ""}`}
            style={{ aspectRatio: `${s.width} / ${s.height}` }}
          >
            <Image src={s.src} alt={s.alt} fill priority sizes="(min-width:1024px) 20vw, 34vw" className="object-cover" />
          </span>
        ))}
        {p.mediaNote && <figcaption className="sr-only">{p.mediaNote}</figcaption>}
      </figure>
    );
  }
  return (
    <figure className="media relative aspect-[16/10] rounded-[var(--radius-xl)] shadow-[var(--shadow-media)]">
      <Image src={cover.src} alt={cover.alt} fill priority sizes="(min-width:1024px) 56vw, 100vw" className="object-cover" />
      {p.previewVideo && <HoverVideo src={p.previewVideo.src} poster={p.previewVideo.poster} alt={cover.alt} autoPlay className="absolute inset-0 size-full object-cover" />}
      {(p.previewVideo?.caption ?? cover.caption) && <figcaption className="media-tag absolute start-3 top-3 max-w-[75%]">{p.previewVideo?.caption ?? cover.caption}</figcaption>}
    </figure>
  );
}

function Fact({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-ink-2">{k}</dt>
      <dd className="mt-0.5 text-body-sm font-semibold text-ink">{v}</dd>
    </div>
  );
}

function Row({ k, v, unset = false }: { k: string; v: string; unset?: boolean }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2.5">
      <dt className="text-ink-2">{k}</dt>
      <dd className={unset ? "text-ink-2 italic" : "text-ink"}>{v}</dd>
    </div>
  );
}
