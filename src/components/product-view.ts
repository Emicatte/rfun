import type { Dict } from "@/i18n/dict/en";
import type { Product } from "@/server/catalog/service";

/** The distinction people navigate by: a game alone, a game with others, or a tool to make things. */
export function experienceLabel(p: Pick<Product, "type" | "categories">, d: Dict): string {
  if (p.type === "ai-tool") return d.kind.creativeTool;
  return p.categories.includes("multiplayer") ? d.kind.multiplayerGame : d.kind.browserGame;
}

export function categoryList(p: Product, categoryNames: Map<string, string>): string {
  return p.categories
    .filter((c) => c !== "multiplayer")
    .map((c) => categoryNames.get(c) ?? c)
    .join(" · ");
}

export function verbFor(p: Pick<Product, "type">, d: Dict): string {
  return p.type === "ai-tool" ? d.play.open : d.play.play;
}

export function isExternal(p: Pick<Product, "launchMode">): boolean {
  return p.launchMode === "redirect";
}

/** Device names in the page's language, in the catalog's order. */
export function deviceNames(devices: string[], names: Dict["devices"]): string[] {
  return devices.map((dv) => (dv === "desktop" || dv === "tablet" || dv === "mobile" ? names[dv] : dv));
}
