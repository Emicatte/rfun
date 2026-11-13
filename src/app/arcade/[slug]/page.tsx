import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProduct } from "@/server/catalog/service";
import { getDb } from "@/server/db";
import { checkLaunch } from "@/server/launch";
import { ArcadePlayer } from "./ArcadePlayer";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProduct(await getDb(), (await params).slug);
  return { title: p ? `Play ${p.name}` : "Not found" };
}

export default async function ArcadePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(await getDb(), slug);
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
