"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/server/audit";
import { requireAdmin } from "@/server/auth/current";
import { getDb, schema } from "@/server/db";
import { checkLaunch } from "@/server/launch";
import { flag } from "@/server/game-time/config";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; ok?: boolean };

const mediaPath = z
  .string()
  .trim()
  .regex(/^\/media\/[a-z0-9/_.-]+$/i, "Use a path under /media/ (upload the file to public/media or your media bucket first)");
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));
const lines = (v: string) =>
  v
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

const packageSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  label: z.string().min(1).max(80),
  entitlement: z.union([
    z.object({ kind: z.literal("credits"), amount: z.number().int().positive() }),
    z.object({ kind: z.literal("time_pass"), days: z.number().int().positive().max(366) }),
    // Game time packages (credited to the user's game time ledger) only once direct purchases are enabled.
    z.object({ kind: z.literal("game_time"), seconds: z.number().int().positive().max(6_000_000) }).refine(() => flag("GAME_TIME_PURCHASES"), "Game time purchases are not enabled"),
  ]),
  price: z.object({ amountMinor: z.number().int().positive(), currency: z.string().regex(/^[A-Z]{3}$/) }),
  test: z.boolean().optional(),
});

const productInput = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, "Lowercase letters, numbers and dashes"),
  name: z.string().trim().min(1).max(60),
  type: z.enum(["game", "ai-tool"]),
  categories: z.array(z.string()).max(6),
  tagline: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000),
  highlights: z.string().max(2000),
  thumbnailSrc: mediaPath,
  thumbnailAlt: z.string().trim().min(1, "Describe the image").max(200),
  thumbnailCaption: optText(160),
  coverSrc: z.union([z.literal(""), mediaPath]),
  coverAlt: z.string().trim().max(200),
  coverCaption: optText(160),
  screenshots: z.string().max(4000),
  videoSrc: z.union([z.literal(""), mediaPath]),
  videoPoster: z.union([z.literal(""), mediaPath]),
  videoCaption: optText(160),
  mediaNote: optText(400),
  controls: z.string().max(2000),
  players: optText(60),
  supportedDevices: z.array(z.enum(["desktop", "tablet", "mobile"])).min(1, "Pick at least one device"),
  status: z.enum(["active", "coming_soon", "disabled"]),
  publication: z.enum(["draft", "published"]),
  launchUrl: z.string().trim().min(1).max(500),
  launchMode: z.enum(["redirect", "embed", "frame"]),
  authenticationRequired: z.boolean(),
  accountNote: optText(200),
  ageRating: optText(60),
  contentNotes: optText(300),
  developer: optText(120),
  productOwner: optText(160),
  serviceOperator: optText(160),
  merchantOfRecord: optText(160),
  supportedCountries: z.string().max(800),
  commercialTermsUrl: z.union([z.literal(""), z.string().url().startsWith("https://")]),
  healthUrl: z.union([z.literal(""), z.string().url()]),
  featured: z.boolean(),
  featuredRank: z.coerce.number().int().min(0).max(1000),
  featuredHeadline: optText(80),
  featuredBlurb: optText(240),
  releasedAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  rechargePackages: z.string().max(4000),
});

function read(form: FormData) {
  const s = (k: string) => String(form.get(k) ?? "");
  return {
    slug: s("slug"),
    name: s("name"),
    type: s("type"),
    categories: form.getAll("categories").map(String),
    tagline: s("tagline"),
    description: s("description"),
    highlights: s("highlights"),
    thumbnailSrc: s("thumbnailSrc"),
    thumbnailAlt: s("thumbnailAlt"),
    thumbnailCaption: s("thumbnailCaption"),
    coverSrc: s("coverSrc"),
    coverAlt: s("coverAlt"),
    coverCaption: s("coverCaption"),
    screenshots: s("screenshots"),
    videoSrc: s("videoSrc"),
    videoPoster: s("videoPoster"),
    videoCaption: s("videoCaption"),
    mediaNote: s("mediaNote"),
    controls: s("controls"),
    players: s("players"),
    supportedDevices: form.getAll("supportedDevices").map(String),
    status: s("status"),
    publication: s("publication"),
    launchUrl: s("launchUrl"),
    launchMode: s("launchMode"),
    authenticationRequired: form.get("authenticationRequired") === "on",
    accountNote: s("accountNote"),
    ageRating: s("ageRating"),
    contentNotes: s("contentNotes"),
    developer: s("developer"),
    productOwner: s("productOwner"),
    serviceOperator: s("serviceOperator"),
    merchantOfRecord: s("merchantOfRecord"),
    supportedCountries: s("supportedCountries"),
    commercialTermsUrl: s("commercialTermsUrl"),
    healthUrl: s("healthUrl"),
    featured: form.get("featured") === "on",
    featuredRank: s("featuredRank") || "100",
    featuredHeadline: s("featuredHeadline"),
    featuredBlurb: s("featuredBlurb"),
    releasedAt: s("releasedAt"),
    rechargePackages: s("rechargePackages"),
  };
}

export async function saveProduct(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = productInput.safeParse(read(form));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { error: "Some fields need attention.", fieldErrors };
  }
  const v = parsed.data;

  const launch = checkLaunch({ launchUrl: v.launchUrl, launchMode: v.launchMode });
  if (!launch.ok) return { error: "Launch destination refused.", fieldErrors: { launchUrl: launch.reason } };

  const screenshots = [];
  for (const line of lines(v.screenshots)) {
    const [src = "", alt = "", caption = ""] = line.split("|").map((x) => x.trim());
    if (!mediaPath.safeParse(src).success || !alt) {
      return { error: "Screenshots: one per line as  /media/path.webp | description | caption", fieldErrors: { screenshots: `Bad line: ${line.slice(0, 60)}` } };
    }
    screenshots.push({ src, alt, ...(caption ? { caption } : {}) });
  }
  const controls = lines(v.controls).map((l) => {
    const [input = "", action = ""] = l.split("|").map((x) => x.trim());
    return { input, action };
  });
  if (controls.some((c) => !c.input || !c.action)) return { error: "Controls: one per line as  Key | Action", fieldErrors: { controls: "Use Key | Action" } };

  let packages: z.infer<typeof packageSchema>[] = [];
  if (v.rechargePackages.trim()) {
    try {
      packages = z.array(packageSchema).max(10).parse(JSON.parse(v.rechargePackages));
    } catch {
      return { error: "Recharge packages must be a JSON array matching the contract.", fieldErrors: { rechargePackages: "Invalid JSON or shape" } };
    }
  }

  const countries = v.supportedCountries
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  if (countries.some((c) => !/^[A-Z]{2}$/.test(c))) return { error: "Countries must be ISO codes.", fieldErrors: { supportedCountries: "Use two-letter codes, e.g. IT, ES" } };

  const values = {
    slug: v.slug,
    name: v.name,
    type: v.type,
    categories: v.categories,
    tagline: v.tagline,
    description: v.description,
    highlights: lines(v.highlights),
    thumbnail: { src: v.thumbnailSrc, alt: v.thumbnailAlt, ...(v.thumbnailCaption ? { caption: v.thumbnailCaption } : {}) },
    cover: v.coverSrc ? { src: v.coverSrc, alt: v.coverAlt || v.thumbnailAlt, ...(v.coverCaption ? { caption: v.coverCaption } : {}) } : null,
    screenshots,
    previewVideo: v.videoSrc && v.videoPoster ? { src: v.videoSrc, poster: v.videoPoster, ...(v.videoCaption ? { caption: v.videoCaption } : {}) } : null,
    mediaNote: v.mediaNote,
    controls,
    players: v.players,
    supportedDevices: v.supportedDevices,
    status: v.status,
    publication: v.publication,
    launchUrl: v.launchUrl,
    launchMode: v.launchMode,
    authenticationRequired: v.authenticationRequired,
    accountNote: v.accountNote,
    ageRating: v.ageRating,
    contentNotes: v.contentNotes,
    developer: v.developer,
    operator: { productOwner: v.productOwner, serviceOperator: v.serviceOperator, merchantOfRecord: v.merchantOfRecord },
    supportedCountries: countries.length ? countries : null,
    commercialTermsUrl: v.commercialTermsUrl || null,
    healthUrl: v.healthUrl || null,
    featured: v.featured,
    featuredRank: v.featuredRank,
    featuredHeadline: v.featuredHeadline,
    featuredBlurb: v.featuredBlurb,
    releasedAt: v.releasedAt || null,
    rechargePackages: packages,
    updatedAt: new Date(),
  };

  const db = await getDb();
  let savedId = id;
  try {
    if (id) {
      await db.update(schema.products).set(values).where(eq(schema.products.id, id));
    } else {
      const [row] = await db.insert(schema.products).values(values).returning({ id: schema.products.id });
      savedId = row!.id;
    }
  } catch (err) {
    if (String((err as { cause?: { code?: string } })?.cause?.code ?? (err as { code?: string }).code) === "23505") {
      return { error: "That slug is already used.", fieldErrors: { slug: "Already used" } };
    }
    throw err;
  }
  await audit(db, { actor: admin.id, action: id ? "catalog.product.updated" : "catalog.product.created", target: v.slug });
  revalidatePath("/", "layout");
  redirect(`/admin/products/${savedId}?saved=1`);
}

const toggles = {
  status: (v: string) => z.enum(["active", "coming_soon", "disabled"]).parse(v),
  publication: (v: string) => z.enum(["draft", "published"]).parse(v),
  featured: (v: string) => v === "true",
} as const;

export async function quickUpdate(form: FormData) {
  const admin = await requireAdmin();
  const id = z.string().uuid().parse(form.get("id"));
  const field = z.enum(["status", "publication", "featured"]).parse(form.get("field"));
  const value = toggles[field](String(form.get("value")));
  const db = await getDb();
  await db
    .update(schema.products)
    .set({ [field]: value, updatedAt: new Date() })
    .where(eq(schema.products.id, id));
  await audit(db, { actor: admin.id, action: `catalog.product.${field}`, target: id, data: { value } });
  revalidatePath("/", "layout");
}

const categoryInput = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/),
  name: z.string().trim().min(1).max(40),
  description: z.string().trim().max(160),
  sortOrder: z.coerce.number().int().min(0).max(1000),
});

export async function saveCategory(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = categoryInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Slug: lowercase and dashes; name required." };
  const db = await getDb();
  await db
    .insert(schema.categories)
    .values(parsed.data)
    .onConflictDoUpdate({ target: schema.categories.slug, set: { name: parsed.data.name, description: parsed.data.description, sortOrder: parsed.data.sortOrder } });
  await audit(db, { actor: admin.id, action: "catalog.category.saved", target: parsed.data.slug });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCategory(form: FormData) {
  const admin = await requireAdmin();
  const slug = z.string().parse(form.get("slug"));
  const db = await getDb();
  const [used] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.products).where(sql`${slug} = any(${schema.products.categories})`);
  if ((used?.n ?? 0) > 0) return; // the UI hides the button for categories in use
  await db.delete(schema.categories).where(eq(schema.categories.slug, slug));
  await audit(db, { actor: admin.id, action: "catalog.category.deleted", target: slug });
  revalidatePath("/", "layout");
}
