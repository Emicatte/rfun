import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeviceList, StatusBadge, TYPE_LABEL } from "@/components/Badges";
import { HoverVideo } from "@/components/HoverVideo";
import { IconArrow, IconLock } from "@/components/icons";
import { PlayButton } from "@/components/PlayButton";
import { formatDate, kindLabel, verbFor } from "@/components/product-view";
import { currentUser } from "@/server/auth/current";
import { getProduct, listCategoriesWithCounts, relatedProducts } from "@/server/catalog/service";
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
  const cover = p.cover ?? p.thumbnail;
  const provider = rechargeProviderOrNull();
  const packages = provider ? p.rechargePackages.filter((pkg) => !pkg.test || provider.isTest) : [];
  const desktopOnly = !p.supportedDevices.includes("mobile") && !p.supportedDevices.includes("tablet");

  return (
    <article>
      <div className="relative isolate h-[52svh] min-h-[360px] overflow-hidden md:h-[62svh]">
        <Image src={cover.src} alt={cover.alt} fill priority sizes="100vw" className="object-cover" />
        {p.previewVideo && <HoverVideo src={p.previewVideo.src} poster={p.previewVideo.poster} alt={cover.alt} autoPlay className="absolute inset-0 size-full object-cover" />}
        <div className="scrim-b absolute inset-0" aria-hidden="true" />
        <p className="media-label absolute right-4 top-4 max-w-[18rem] text-right">{p.previewVideo?.caption ?? cover.caption ?? ""}</p>
      </div>

      <div className="shell relative -mt-40 md:-mt-48">
        <Link href="/games" className="btn btn-quiet text-sm text-mute">
          <IconArrow size={16} className="rotate-180" /> All titles
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-mute">
          <StatusBadge status={p.status} />
          <span>{kindLabel(p, names)}</span>
        </div>
        <h1 className="mt-3 text-[clamp(2.8rem,7vw,6rem)] font-extrabold">{p.name}</h1>
        <p className="mt-4 max-w-2xl text-lg text-paper/85 md:text-xl">{p.tagline}</p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <PlayButton slug={p.slug} name={p.name} status={p.status} devices={p.supportedDevices} verb={verbFor(p)} />
          <span className="flex items-center gap-3 text-sm text-mute">
            <DeviceList devices={p.supportedDevices} />
            {desktopOnly && <span>Computer with keyboard and mouse</span>}
          </span>
        </div>
        {p.accountNote && (
          <p className="mt-4 flex items-center gap-2 text-sm text-mute">
            {p.authenticationRequired && <IconLock size={16} />}
            {p.accountNote}
          </p>
        )}
        {p.launchMode === "redirect" && p.status === "active" && (
          <p className="mt-1 text-sm text-faint">Opens {p.name}&apos;s own site. Use your browser&apos;s back button to return here.</p>
        )}
      </div>

      <div className="shell mt-16 grid gap-14 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
        <div className="min-w-0">
          <section aria-labelledby="about">
            <h2 id="about" className="text-2xl font-bold md:text-3xl">
              About
            </h2>
            <p className="mt-4 max-w-3xl text-lg leading-relaxed text-paper/85">{p.description}</p>
          </section>

          {p.highlights.length > 0 && (
            <section aria-labelledby="inside" className="mt-14">
              <h2 id="inside" className="text-2xl font-bold md:text-3xl">
                {p.type === "game" ? "Inside the game" : "What you can do"}
              </h2>
              <ul className="mt-6 grid gap-px overflow-hidden rounded-[var(--radius-tile)] border border-white/10 bg-white/10 sm:grid-cols-2">
                {p.highlights.map((h) => (
                  <li key={h} className="bg-ink-1 p-5 text-paper/90">
                    {h}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {p.screenshots.length > 0 && (
            <section aria-labelledby="shots" className="mt-14">
              <h2 id="shots" className="text-2xl font-bold md:text-3xl">
                {p.type === "game" ? "Screenshots" : "Made with it"}
              </h2>
              <Gallery items={p.screenshots} />
              {p.mediaNote && <p className="meta mt-4">{p.mediaNote}</p>}
            </section>
          )}

          {p.controls.length > 0 && (
            <section aria-labelledby="controls" className="mt-14">
              <h2 id="controls" className="text-2xl font-bold md:text-3xl">
                Controls
              </h2>
              <table className="mt-6 w-full max-w-2xl text-left">
                <tbody className="divide-y divide-white/10">
                  {p.controls.map((c) => (
                    <tr key={c.input}>
                      <th scope="row" className="w-44 py-3 pr-4 align-top font-semibold">
                        <kbd className="rounded-md border border-white/20 bg-ink-2 px-2 py-1 font-sans text-sm">{c.input}</kbd>
                      </th>
                      <td className="py-3 text-paper/85">{c.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {packages.length > 0 && (
            <section aria-labelledby="recharge" className="mt-14">
              <h2 id="recharge" className="text-2xl font-bold md:text-3xl">
                Recharge
              </h2>
              <RechargePanel productSlug={p.slug} packages={packages} signedIn={!!user} isTest={provider!.isTest} />
            </section>
          )}
        </div>

        <aside aria-label="Details" className="lg:pt-2">
          <dl className="divide-y divide-white/10 border-y border-white/10 text-sm">
            <Row k="Type" v={TYPE_LABEL[p.type]} />
            <Row k="Players" v={p.players ?? (p.type === "game" ? NOT_SET : "Single user")} />
            <Row k="Devices" v={p.supportedDevices.map((d) => ({ desktop: "Computer", tablet: "Tablet", mobile: "Phone" })[d] ?? d).join(", ")} />
            <Row k="Age rating" v={p.ageRating ?? "Not yet rated"} />
            {p.contentNotes && <Row k="Content" v={p.contentNotes} />}
            <Row k="Account" v={p.authenticationRequired ? "Required" : "Not required"} />
            <Row k="Released" v={p.releasedAt ? formatDate(p.releasedAt) : "Not listed"} />
            <Row k="Developer" v={p.developer ?? NOT_SET} />
            <Row k="Product owner" v={p.operator.productOwner ?? NOT_SET} />
            <Row k="Operated by" v={p.operator.serviceOperator ?? NOT_SET} />
            <Row k="Seller of record" v={p.operator.merchantOfRecord ?? NOT_SET} />
            <Row k="Availability" v={p.supportedCountries?.length ? p.supportedCountries.join(", ") : "No country restrictions configured yet"} />
          </dl>
          {p.commercialTermsUrl && (
            <a href={p.commercialTermsUrl} className="mt-4 inline-flex text-sm text-mute underline underline-offset-4 hover:text-paper" rel="noopener">
              Commercial terms for {p.name}
            </a>
          )}
          <p className="meta mt-5">
            Problems with {p.name}? <Link href="/support" className="underline underline-offset-4 hover:text-paper">Contact support</Link>.
          </p>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="shell mt-24" aria-labelledby="related">
          <h2 id="related" className="text-2xl font-bold md:text-3xl">
            You might also like
          </h2>
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r) => (
              <li key={r.slug}>
                <Link href={`/games/${r.slug}`} className="group flex items-center gap-4 rounded-[var(--radius-tile)] border border-white/[0.08] bg-ink-1 p-3 hover:border-white/25">
                  <span className="relative aspect-[16/10] w-32 shrink-0 overflow-hidden rounded-xl">
                    <Image src={r.thumbnail.src} alt="" fill sizes="128px" className="tile-media object-cover" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold group-hover:text-volt">{r.name}</span>
                    <span className="line-clamp-2 block text-sm text-mute">{r.tagline}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-3">
      <dt className="text-mute">{k}</dt>
      <dd className={v === NOT_SET || v.startsWith("Not ") || v.startsWith("No country") ? "text-faint" : "text-paper"}>{v}</dd>
    </div>
  );
}
