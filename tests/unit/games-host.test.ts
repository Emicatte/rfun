import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM module without types
import { commonHeaders, contentSecurityPolicy, typeFor } from "../../games-host/headers.mjs";

const root = join(process.cwd(), "games-host", "public");

describe("games host headers", () => {
  it.each([
    ["Build/x.wasm.br", "application/wasm", "br"],
    ["Build/x.framework.js.br", "text/javascript; charset=utf-8", "br"],
    ["Build/x.data.br", "application/octet-stream", "br"],
    ["Build/x.wasm", "application/wasm", undefined],
    ["Build/x.data", "application/octet-stream", undefined],
    ["Build/GSS-0001 JellyMerge.wasm.gz", "application/wasm", "gzip"],
    ["Build/x.framework.js.gz", "text/javascript; charset=utf-8", "gzip"],
    ["player.html", "text/html; charset=utf-8", undefined],
  ])("%s", (path, type, encoding) => {
    expect(typeFor(path)).toEqual({ type, encoding });
  });

  it("lets Unity compile WebAssembly but talk to nobody else, and only the portal may frame it", () => {
    const csp: string = contentSecurityPolicy(["https://portal.example"]);
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("'unsafe-inline'");
    // One outside address only: Game Surge Studios' control panel, exactly that host.
    expect(csp).toContain("connect-src 'self' data: blob: https://panelstatus-default-rtdb.firebaseio.com;");
    expect(csp).not.toMatch(/\*\.firebaseio|https:\s|https:;/);
    expect(csp).toContain("frame-ancestors 'self' https://portal.example");
    expect(commonHeaders(["https://portal.example"])["Permissions-Policy"]).toContain("payment=()");
  });
});

describe("player config", () => {
  const player = readFileSync(join(root, "player.js"), "utf8");
  it.each(["jellymerge", "emoji-down-the-hill", "shootyclocks", "endless-turns", "minesweeping", "stack-it", "bicycles-race", "ball-sort", "rainbow-jump", "tomino", "arrow-escape", "color-connect-3d", "card-stack", "hexagon-stack", "park-inc", "rescue-animal", "tile-match", "vehicle-factory", "endless-runner", "puzzle-match", "water-sort-puzzle", "squad-shooter", "cube-jump", "brick-breaker", "connect", "match-fresh-juice", "fast-food-rush", "bus-stop-jam", "ball-hop", "tennis-smash", "foam-shooter", "boat-ride", "knife-hit", "merge-room", "stealth-assassins", "hide-find-seek", "perfect-hotel", "prison-escape-plan", "stamp-it", "war-friends", "zombie-drive", "rescue-hero-2", "zigzag-infinite-runner", "master-gun"])("every build file %s needs is present", (id) => {
    const block = player.slice(player.indexOf(id.includes("-") ? `"${id}"` : `${id}:`));
    const dir = /dir: "\/([^"]+)\/"/.exec(block)![1]!;
    const files = ["loader", "dataUrl", "frameworkUrl", "codeUrl"].map((k) => new RegExp(`${k}: "([^"]+)"`).exec(block)![1]!);
    const end = block.indexOf("},");
    for (const key of ["phoneCodeUrl", "phoneDataUrl"]) {
      const phone = new RegExp(`${key}: "([^"]+)"`).exec(block.slice(0, end));
      if (phone) files.push(phone[1]!);
    }
    for (const f of files) expect(existsSync(join(root, dir, f)), `${dir}/${f}`).toBe(true);
  });
  it("lets only Game Surge Studios' games reach their studio panel", () => {
    const blocks = player.slice(player.indexOf("const GAMES"), player.indexOf("\n};")).split(/\n  (?=[\w"-]+: \{)/).slice(1);
    const withPanel = blocks.filter((b) => b.includes("studioPanel: true")).map((b) => /^"?([\w-]+)"?:/.exec(b)![1]);
    expect(withPanel).toEqual(["jellymerge", "emoji-down-the-hill", "shootyclocks", "endless-turns", "minesweeping", "stack-it", "bicycles-race", "ball-sort", "rainbow-jump", "tomino", "arrow-escape", "color-connect-3d", "card-stack", "hexagon-stack", "park-inc", "rescue-animal", "tile-match", "vehicle-factory", "endless-runner", "puzzle-match", "water-sort-puzzle", "squad-shooter", "cube-jump", "brick-breaker", "connect", "match-fresh-juice", "fast-food-rush", "bus-stop-jam", "ball-hop", "tennis-smash", "foam-shooter", "boat-ride", "knife-hit", "merge-room", "stealth-assassins", "hide-find-seek", "perfect-hotel", "prison-escape-plan", "stamp-it", "war-friends", "zombie-drive", "rescue-hero-2", "zigzag-infinite-runner", "master-gun"]);
    // The exact origin, checked as an origin (not a suffix), and only for a game that has the flag.
    expect(player).toContain('currentGame?.studioPanel && url.origin === "https://panelstatus-default-rtdb.firebaseio.com"');
  });
  it("runs a framework from its own URL only for the game whose loader uses a blob: URL", () => {
    // Tomino's (older) Unity loader runs framework.js from a blob:, which the CSP does not allow;
    // player.js hands it the file's own URL instead. The CSP itself stays without blob: scripts.
    const blocks = player.slice(player.indexOf("const GAMES"), player.indexOf("\n};")).split(/\n  (?=[\w"-]+: \{)/).slice(1);
    const fromBlob = blocks.filter((b) => b.includes("frameworkFromBlob: true")).map((b) => /^"?([\w-]+)"?:/.exec(b)![1]);
    expect(fromBlob).toEqual(["tomino", "color-connect-3d", "park-inc", "endless-runner", "puzzle-match"]);
    expect(readFileSync(join(root, "tomino/Build/GSS-0011 Tomino.loader.js"), "utf8")).toContain('URL.createObjectURL(new Blob([e],{type:"application/javascript"}))');
  });
});

describe("builds stored Brotli-compressed by us", () => {
  // Minesweeping, Stack It and Bicycles Race came uncompressed; tools/brotli.mjs stores them as .br.
  // The browser undoes Content-Encoding: br, so the game must get valid Unity files back.
  it.each([
    ["minesweeping", "GSS-0005 Minesweeping"],
    ["stack-it", "GSS-0006 StackIt"],
    ["bicycles-race", "GSS-0008 BicyclesRace"],
    ["rainbow-jump", "GSS-0010 RainbowJump"],
    ["tomino", "GSS-0011 Tomino"],
    ["card-stack", "GSS-0013 CardStack"],
    ["hexagon-stack", "GSS-0013 HexagonStack"],
  ])("%s decompresses to a WebAssembly module and Unity data", (dir, name) => {
    const build = join(root, dir, "Build");
    const wasm = brotliDecompressSync(readFileSync(join(build, `${name}.wasm.br`)));
    expect([...wasm.subarray(0, 4)]).toEqual([0x00, 0x61, 0x73, 0x6d]);
    const data = brotliDecompressSync(readFileSync(join(build, `${name}.data.br`)));
    expect(data.subarray(0, 16).toString("latin1")).toContain("UnityWebData");
    expect(brotliDecompressSync(readFileSync(join(build, `${name}.framework.js.br`))).toString("utf8", 0, 200)).toMatch(/function|var|unityFramework/);
  });
});

describe("privacy notice and the studio panel", () => {
  // Regression (audit 2026-12-02): the notice named 3 of the 14 games that report play time to
  // Game Surge Studios. It must never name a subset: either every such game, or none.
  it("does not name only some of the games that report play time to their studio", async () => {
    const { LEGAL_DOCS } = await import("@/content/legal");
    const player = readFileSync(join(root, "player.js"), "utf8");
    const blocks = player.slice(player.indexOf("const GAMES"), player.indexOf("\n};")).split(/\n  (?=[\w"-]+: \{)/).slice(1);
    const panelIds = blocks.filter((b) => b.includes("studioPanel: true")).map((b) => /^"?([\w-]+)"?:/.exec(b)![1]!);
    const { SEED_PRODUCTS } = await import("@/server/catalog/seed");
    const names: Record<string, string> = Object.fromEntries(SEED_PRODUCTS.map((p) => [p.slug, p.name]));
    expect(panelIds.every((id) => id in names), "every panel game has a display name here").toBe(true);
    // The Privacy Notice (every language it is written in) is where those games are described.
    for (const [locale, doc] of Object.entries(LEGAL_DOCS.privacy)) {
      const text = JSON.stringify(doc);
      expect(text, locale).toContain("Game Surge Studios");
      const named = panelIds.filter((id) => text.includes(names[id]!));
      expect([0, panelIds.length], `${locale} names ${named.length} of ${panelIds.length}`).toContain(named.length);
    }
  });
});
