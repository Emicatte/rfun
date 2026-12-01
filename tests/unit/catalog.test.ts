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
    expect(SEED_PRODUCTS.map((p) => p.slug)).toEqual(["scrapline", "rfun", "ring-shift", "pizza-panic", "dominobreak", "jellymerge", "emoji-down-the-hill", "shootyclocks", "endless-turns", "minesweeping", "stack-it", "bicycles-race", "ball-sort", "rainbow-jump", "tomino", "arrow-escape", "color-connect-3d", "card-stack", "hexagon-stack"]);
    // Framed games point at GAMES_HOST_URL (localhost here); in production that is an https games host.
    const games = "https://games.example";
    const production = { production: true, frameOrigins: new Set([games]), appOrigin: "https://portal.example" };
    for (const p of SEED_PRODUCTS) {
      const launchUrl = p.launchMode === "frame" ? p.launchUrl.replace("http://localhost:3400", games) : p.launchUrl;
      expect(checkLaunch({ launchUrl, launchMode: p.launchMode! }, production).ok, p.slug).toBe(true);
    }
    expect(SEED_PRODUCTS.filter((p) => p.launchMode === "frame").map((p) => p.launchUrl)).toEqual([
      "http://localhost:3400/player.html?game=pizza-panic",
      "http://localhost:3400/player.html?game=dominobreak",
      "http://localhost:3400/player.html?game=jellymerge",
      "http://localhost:3400/player.html?game=emoji-down-the-hill",
      "http://localhost:3400/player.html?game=shootyclocks",
      "http://localhost:3400/player.html?game=endless-turns",
      "http://localhost:3400/player.html?game=minesweeping",
      "http://localhost:3400/player.html?game=stack-it",
      "http://localhost:3400/player.html?game=bicycles-race",
      "http://localhost:3400/player.html?game=ball-sort",
      "http://localhost:3400/player.html?game=rainbow-jump",
      "http://localhost:3400/player.html?game=tomino",
      "http://localhost:3400/player.html?game=arrow-escape",
      "http://localhost:3400/player.html?game=color-connect-3d",
      "http://localhost:3400/player.html?game=card-stack",
      "http://localhost:3400/player.html?game=hexagon-stack",
    ]);
  });
  it("filters by category, type, device and search", async () => {
    expect((await listProducts(db, { category: "multiplayer" })).map((p) => p.slug)).toEqual(["scrapline"]);
    expect((await listProducts(db, { type: "ai-tool" })).map((p) => p.slug)).toEqual(["rfun"]);
    expect((await listProducts(db, { device: "mobile" })).map((p) => p.slug).sort()).toEqual(["arrow-escape", "ball-sort", "bicycles-race", "card-stack", "color-connect-3d", "dominobreak", "emoji-down-the-hill", "endless-turns", "hexagon-stack", "jellymerge", "minesweeping", "pizza-panic", "rainbow-jump", "rfun", "ring-shift", "shootyclocks", "stack-it"]);
    expect((await listProducts(db, { q: "pizza" })).map((p) => p.slug)).toEqual(["pizza-panic"]);
    expect((await listProducts(db, { q: "jelly" })).map((p) => p.slug)).toEqual(["jellymerge"]);
    expect((await listProducts(db, { q: "emoji" })).map((p) => p.slug)).toEqual(["emoji-down-the-hill"]);
    expect((await listProducts(db, { q: "clocks" })).map((p) => p.slug)).toEqual(["shootyclocks"]);
    expect((await listProducts(db, { q: "mine" })).map((p) => p.slug)).toEqual(["minesweeping"]);
    expect((await listProducts(db, { q: "bicycle" })).map((p) => p.slug)).toEqual(["bicycles-race"]);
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
    expect(cats.map((c) => c.slug)).toEqual(["multiplayer", "action", "arcade", "casual", "puzzle", "ai-creativity"]);
  });
  it("orders recently added by when titles joined the catalog", async () => {
    expect((await listRecentlyAdded(db)).map((p) => p.slug)).toEqual(["hexagon-stack", "card-stack", "color-connect-3d", "arrow-escape", "tomino", "rainbow-jump"]);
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
