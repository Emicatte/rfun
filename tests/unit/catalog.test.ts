import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getProduct, listCategoriesWithCounts, listFeatured, listProducts, listRecentlyAdded, toPublic } from "@/server/catalog/service";
import { createTestDb, type Db, schema } from "@/server/db";
import { checkLaunch } from "@/server/launch";
import { SEED_PRODUCTS } from "@/server/catalog/seed";
import { roleFor } from "@/server/auth/session";

let db: Db;
beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

describe("catalog", () => {
  it("seeds only real products, all launchable under the launch policy", () => {
    expect(SEED_PRODUCTS.map((p) => p.slug)).toEqual(["scrapline", "rfun", "ring-shift"]);
    for (const p of SEED_PRODUCTS) {
      expect(checkLaunch({ launchUrl: p.launchUrl, launchMode: p.launchMode! }, { production: true }).ok, p.slug).toBe(true);
    }
  });
  it("filters by category, type, device and search", async () => {
    expect((await listProducts(db, { category: "multiplayer" })).map((p) => p.slug)).toEqual(["scrapline"]);
    expect((await listProducts(db, { type: "ai-tool" })).map((p) => p.slug)).toEqual(["rfun"]);
    expect((await listProducts(db, { device: "mobile" })).map((p) => p.slug).sort()).toEqual(["rfun", "ring-shift"]);
    expect((await listProducts(db, { q: "orbit" })).map((p) => p.slug)).toEqual(["ring-shift"]);
    expect(await listProducts(db, { q: "%" })).toHaveLength(0);
  });
  it("hides drafts and disabled products everywhere", async () => {
    await db.update(schema.products).set({ publication: "draft" }).where(eq(schema.products.slug, "ring-shift"));
    expect((await listProducts(db)).map((p) => p.slug)).not.toContain("ring-shift");
    expect(await getProduct(db, "ring-shift")).toBeNull();
    expect((await listFeatured(db)).map((p) => p.slug)).not.toContain("ring-shift");
    await db.update(schema.products).set({ publication: "published", status: "disabled" }).where(eq(schema.products.slug, "ring-shift"));
    expect(await getProduct(db, "ring-shift")).toBeNull();
    await db.update(schema.products).set({ status: "active" }).where(eq(schema.products.slug, "ring-shift"));
  });
  it("shows only categories that have products", async () => {
    const cats = await listCategoriesWithCounts(db);
    expect(cats.map((c) => c.slug)).toEqual(["multiplayer", "action", "arcade", "casual", "ai-creativity"]);
  });
  it("orders recently added by release date", async () => {
    expect((await listRecentlyAdded(db)).map((p) => p.slug)).toEqual(["ring-shift", "scrapline", "rfun"]);
  });
  it("public JSON launches through the portal, never exposes internal URLs", async () => {
    const p = toPublic((await getProduct(db, "scrapline"))!);
    expect(p.launchUrl).toBe("/play/scrapline");
    expect(JSON.stringify(p)).not.toContain("api/p2p");
  });
  it("seeds no recharge packages unless the sandbox asks for them", async () => {
    const plain = await createTestDb();
    const { seedCatalog } = await import("@/server/catalog/seed");
    await seedCatalog(plain, { includeTestPackages: false });
    const rows = await plain.select().from(schema.products);
    expect(rows.every((r) => r.rechargePackages.length === 0)).toBe(true);
  });
});

describe("admin role", () => {
  it("needs a verified e-mail listed in ADMIN_EMAILS", () => {
    const env = { ADMIN_EMAILS: "Boss@Example.com, other@example.com" } as unknown as NodeJS.ProcessEnv;
    expect(roleFor("boss@example.com", true, env)).toBe("admin");
    expect(roleFor("boss@example.com", false, env)).toBe("user");
    expect(roleFor("someone@example.com", true, env)).toBe("user");
    expect(roleFor(null, true, env)).toBe("user");
  });
});
