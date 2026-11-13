import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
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
    ["player.html", "text/html; charset=utf-8", undefined],
  ])("%s", (path, type, encoding) => {
    expect(typeFor(path)).toEqual({ type, encoding });
  });

  it("lets Unity compile WebAssembly but talk to nobody else, and only the portal may frame it", () => {
    const csp: string = contentSecurityPolicy(["https://portal.example"]);
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).toContain("connect-src 'self' data: blob:");
    expect(csp).toContain("frame-ancestors 'self' https://portal.example");
    expect(commonHeaders(["https://portal.example"])["Permissions-Policy"]).toContain("payment=()");
  });
});

describe("player config", () => {
  const player = readFileSync(join(root, "player.js"), "utf8");
  it.each(["dominobreak", "pizza-panic"])("every build file %s needs is present", (id) => {
    const block = player.slice(player.indexOf(id.includes("-") ? `"${id}"` : `${id}:`));
    const dir = /dir: "\/([^"]+)\/"/.exec(block)![1]!;
    const files = ["loader", "dataUrl", "frameworkUrl", "codeUrl"].map((k) => new RegExp(`${k}: "([^"]+)"`).exec(block)![1]!);
    for (const f of files) expect(existsSync(join(root, dir, f)), `${dir}/${f}`).toBe(true);
  });
});
