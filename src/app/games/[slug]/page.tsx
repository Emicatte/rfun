import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge, TYPE_LABEL } from "@/components/Badges";
import { HoverVideo } from "@/components/HoverVideo";
import { DEVICE_LABEL, IconLock } from "@/components/icons";
import { PlayButton } from "@/components/PlayButton";
import { ProductCard } from "@/components/ProductCard";
import { categoryList, experienceLabel, formatDate, isExternal, verbFor } from "@/components/product-view";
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
  const p = await getProduct(await getDb(), (await params).slug);
  if (!p) return { title: "Not found" };
  return { title: p.name, description: p.tagline, openGraph: { images: [{ url: (p.cover ?? p.thumbnail).src }] } };
}

const NOT_SET = "Not yet specified";

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const db = await getDb();
  const p = await getProduct(db, slug);
  if (!p) notFound();
  const [categories, related, user] = await Promise.all([listCategoriesWithCounts(db), relatedProducts(db, p), currentUser()]);
  const names = new Map(categories.map((c) => [c.slug, c.name]));
  const provider = rechargeProviderOrNull();
  const packages = provider ? p.rechargePackages.filter((pkg) => !pkg.test || provider.isTest) : [];
  const desktopOnly = !p.supportedDevices.includes("mobile") && !p.supportedDevices.includes("tablet");
  const devices = p.supportedDevices.map((d) => DEVICE_LABEL[d] ?? d).join(", ");
  const external = isExternal(p);
  const cats = categoryList(p, names);

  return (
    <article>
      <nav aria-label="Breadcrumb" className="page pt-6">
        <ol className="flex flex-wrap items-center gap-1.5 text-body-sm text-ink-2">
          <li>
            <Link href="/games" className="hover:text-ink">
              Catalog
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
            {experienceLabel(p)}
            {cats && <span className="font-normal"> · {cats}</span>}
          </p>
          <h1 className="mt-3 text-h1">{p.name}</h1>
          <p className="mt-4 max-w-xl text-body-lg text-ink-2">{p.tagline}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <PlayButton slug={p.slug} name={p.name} status={p.status} devices={p.supportedDevices} verb={verbFor(p)} external={external} size="lg" />
            <StatusBadge status={p.status} />
          </div>
          {p.status === "active" && (
            <p className="mt-3 text-caption text-ink-2">
              {external ? `Opens ${p.name}'s own site (${hostOf(p.launchUrl)}). Use your browser's back button to return here.` : `Plays right here, in ${BRAND.name}. Nothing to install.`}
            </p>
          )}
          <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-6 sm:grid-cols-3">
            <Fact k="Plays on" v={desktopOnly ? "Computer (keyboard and mouse)" : devices} />
            <Fact k="Players" v={p.players ?? (p.type === "game" ? NOT_SET : "Just you")} />
            <Fact
              k="Account"
              v={
                <span className="inline-flex items-center gap-1.5">
                  {p.authenticationRequired && <IconLock size={15} />}
                  {p.authenticationRequired ? (p.slug === "rfun" ? "Rfun Studio account" : "Required") : "Not needed"}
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
                Overview
              </h2>
              <p className="mt-4 max-w-[68ch] text-body-lg text-ink">{p.description}</p>
              {p.highlights.length > 0 && (
                <>
                  <h3 className="mt-10 text-h4">{p.type === "game" ? "Inside the game" : "What you can do"}</h3>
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
                  {p.type === "game" ? "Screenshots" : "Made with it"}
                </h2>
                <Gallery items={p.screenshots} />
                {p.mediaNote && <p className="mt-4 text-caption text-ink-2">{p.mediaNote}</p>}
              </section>
            )}

            {p.controls.length > 0 && (
              <section aria-labelledby="controls">
                <h2 id="controls" className="text-h2">
                  Controls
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
                  Recharge
                </h2>
                <RechargePanel productSlug={p.slug} packages={packages} signedIn={!!user} isTest={provider!.isTest} />
              </section>
            )}
          </div>

          <aside aria-labelledby="details" className="lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
            <div className="rounded-[var(--radius-lg)] border border-line bg-bg p-5">
              <h2 id="details" className="text-h4">
                Details
              </h2>
              <dl className="mt-3 divide-y divide-line text-body-sm">
                <Row k="Type" v={TYPE_LABEL[p.type]} />
                {cats && <Row k="Categories" v={cats} />}
                <Row k="Age rating" v={p.ageRating ?? "Not yet rated"} />
                {p.contentNotes && <Row k="Content" v={p.contentNotes} />}
                <Row k="Runs" v={external ? `On its own site, ${hostOf(p.launchUrl)}` : `Inside ${BRAND.name}`} />
                <Row k="Released" v={p.releasedAt ? formatDate(p.releasedAt) : "Not listed"} />
                <Row k={`On ${BRAND.name} since`} v={formatDate(new Date(p.createdAt))} />
                <Row k="Developer" v={p.developer ?? NOT_SET} />
              </dl>
              <h3 className="mt-6 text-label text-ink">
                Who runs it
              </h3>
              <dl className="mt-1 divide-y divide-line text-body-sm">
                <Row k="Product owner" v={p.operator.productOwner ?? NOT_SET} />
                <Row k="Operated by" v={p.operator.serviceOperator ?? NOT_SET} />
                <Row k="Seller of record" v={p.operator.merchantOfRecord ?? NOT_SET} />
                <Row k="Availability" v={p.supportedCountries?.length ? p.supportedCountries.join(", ") : "No country restrictions configured yet"} />
              </dl>
              {p.commercialTermsUrl && (
                <a href={p.commercialTermsUrl} className="link mt-4 inline-flex text-body-sm" rel="noopener">
                  Commercial terms for {p.name}
                </a>
              )}
              <p className="mt-5 border-t border-line pt-4 text-body-sm text-ink-2">
                Problems with {p.name}?{" "}
                <Link href="/support" className="link">
                  Contact support
                </Link>
              </p>
            </div>
          </aside>
        </div>
      </div>

      {related.length > 0 && (
        <section className="page section" aria-labelledby="related">
          <SectionHeader id="related" eyebrow="Keep exploring" title="More to play and make" link={{ href: "/games", label: "Catalog" }} />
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
            className={`relative block overflow-hidden rounded-[14px] shadow-[var(--shadow-media)] ${i === 1 ? "z-10 h-[86%]" : "h-[72%] opacity-95"} ${i === 0 ? "-mr-[3%]" : i === 2 ? "-ml-[3%]" : ""}`}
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
      {(p.previewVideo?.caption ?? cover.caption) && <figcaption className="media-tag absolute left-3 top-3 max-w-[75%]">{p.previewVideo?.caption ?? cover.caption}</figcaption>}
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

function Row({ k, v }: { k: string; v: string }) {
  const unset = v === NOT_SET || v === "Not listed" || v === "Not yet rated" || v.startsWith("No country");
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2.5">
      <dt className="text-ink-2">{k}</dt>
      <dd className={unset ? "text-ink-2 italic" : "text-ink"}>{v}</dd>
    </div>
  );
}
