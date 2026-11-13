import { expect, type Page, test } from "@playwright/test";
import { stubExternalProducts } from "./helpers";

/**
 * The two Unity WebGL games run from the separate games host (games-host/serve.mjs on :3400),
 * framed by the portal. These tests load the real builds in Chrome (WebGL through SwiftShader)
 * and play past the menu: a catalog entry alone is not an integration.
 */
const GAMES = "http://localhost:3400";

test.beforeEach(async ({ page }) => stubExternalProducts(page));

async function launch(page: Page, slug: string) {
  await page.goto(`/games/${slug}`);
  await page.getByTestId(`play-${slug}`).first().click();
  await expect(page).toHaveURL(new RegExp(`/arcade/${slug}$`));
  const frame = page.getByTestId("arcade-frame");
  await expect(frame).toHaveAttribute("src", `${GAMES}/player.html?game=${slug}`);
  // Own origin for the game (its saves), never ours: allow-same-origin applies to the games host.
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts allow-same-origin allow-pointer-lock");
  await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-game-state", "ready", { timeout: 150_000 });
  const canvas = page.frameLocator('[data-testid="arcade-frame"]').locator("#unity-canvas");
  await expect(canvas).toBeVisible();
  return { frame, canvas };
}

async function tap(page: Page, canvas: ReturnType<Page["locator"]>, fx: number, fy: number) {
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
}

test.describe("Unity games", () => {
  test.setTimeout(240_000);

  for (const g of [
    { slug: "pizza-panic", name: "Pizza Panic", steps: [[0.5, 0.6]] },
    // Play on the menu, then a tap on the track starts the ball.
    { slug: "dominobreak", name: "DominoBreak", steps: [[0.5, 0.6], [0.5, 0.6]] },
  ] as const) {
    test(`${g.name} loads from the games host, starts from its menu and comes back`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const { frame, canvas } = await launch(page, g.slug);
      const outer = page.frameLocator('[data-testid="arcade-frame"]').locator("html");
      await expect(outer).toHaveAttribute("data-state", "ready");
      await page.waitForTimeout(3000);
      const menu = await frame.screenshot();
      for (const [fx, fy] of g.steps) {
        await tap(page, canvas, fx, fy);
        await page.waitForTimeout(4000);
      }
      const after = await frame.screenshot();
      expect(Buffer.compare(menu, after), "the screen changed after input").not.toBe(0);
      expect(errors).toEqual([]);

      await page.getByRole("link", { name: new RegExp(`Back to\\s+${g.name}`) }).click();
      await expect(page).toHaveURL(new RegExp(`/games/${g.slug}$`));
      await expect(page.getByRole("heading", { level: 1, name: g.name })).toBeVisible();
    });
  }

  test("full screen shows only the game and returns to the page", async ({ page }) => {
    const { frame } = await launch(page, "dominobreak");
    const stage = page.getByTestId("arcade-stage");
    await page.getByTestId("arcade-fullscreen").click();
    await expect(stage).not.toHaveAttribute("data-full", "off");
    const box = (await frame.boundingBox())!;
    // The game takes the screen's height, less the slim bar with the way out.
    expect(box.height).toBeGreaterThan(900 - 60);
    await expect(page.getByTestId("arcade-exit-fullscreen")).toBeVisible();
    await page.getByTestId("arcade-exit-fullscreen").click();
    await expect(stage).toHaveAttribute("data-full", "off");
    // Same game, still running: the frame was not reloaded.
    await expect(stage).toHaveAttribute("data-game-state", "ready");
    expect(await page.frameLocator('[data-testid="arcade-frame"]').locator("html").getAttribute("data-profile")).toBe("computer");
  });

  test("the frame keeps the game's shape and fits the window", async ({ page }) => {
    const { frame } = await launch(page, "pizza-panic");
    const box = (await frame.boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(900);
    expect(box.width / box.height).toBeCloseTo(480 / 848, 1);
  });

  test("the games host serves the builds the way Unity needs", async ({ request }) => {
    const wasm = await request.head(`${GAMES}/pizza-panic/Build/PizzaPanicWebGL.wasm.br`);
    expect(wasm.status()).toBe(200);
    expect(wasm.headers()["content-encoding"]).toBe("br");
    expect(wasm.headers()["content-type"]).toBe("application/wasm");
    const plain = await request.head(`${GAMES}/dominobreak/Build/Dominos.wasm`);
    expect(plain.headers()["content-type"]).toBe("application/wasm");
    expect(plain.headers()["content-encoding"]).toBeUndefined();
    const player = await request.get(`${GAMES}/player.html?game=dominobreak`);
    const csp = player.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).toContain("connect-src 'self' data: blob:");
    expect(csp).toContain("frame-ancestors 'self' http://localhost:3100");
    expect((await request.get(`${GAMES}/..%2f..%2fpackage.json`)).status()).toBeGreaterThanOrEqual(400);
    const phone = await request.head(`${GAMES}/pizza-panic/Build/PizzaPanicWebGL.mobile.wasm.br`);
    expect(phone.headers()["content-encoding"]).toBe("br");
    expect(phone.headers()["content-type"]).toBe("application/wasm");
  });
});
