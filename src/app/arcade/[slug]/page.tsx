import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { localizeProduct } from "@/i18n/catalog";
import { getI18n } from "@/i18n/server";
import { getProduct } from "@/server/catalog/service";
import { getDb } from "@/server/db";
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
  return (
    <ArcadePlayer
      slug={product.slug}
      name={product.name}
      mode={launch.mode}
      src={launch.mode === "embed" ? launch.path : launch.url}
      controls={product.controls}
    />
  );
}
