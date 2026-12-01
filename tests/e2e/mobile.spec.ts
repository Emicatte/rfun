import { expect, test } from "@playwright/test";
import { stubExternalProducts } from "./helpers";

test.beforeEach(async ({ page }) => stubExternalProducts(page));

for (const path of ["/", "/games", "/games/scrapline", "/games/pizza-panic", "/games/dominobreak", "/games/jellymerge", "/games/emoji-down-the-hill", "/games/shootyclocks", "/games/endless-turns", "/games/minesweeping", "/games/stack-it", "/games/bicycles-race", "/games/ball-sort", "/games/rainbow-jump", "/games/tomino", "/games/arrow-escape", "/games/color-connect-3d", "/games/card-stack", "/games/hexagon-stack", "/games/rfun", "/rfun", "/support", "/profile"]) {
  test(`no horizontal overflow on ${path}`, async ({ page }) => {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("mobile menu opens and navigates", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator("#mobile-nav").getByRole("link", { name: "Games", exact: true }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test("a desktop-only game is not launched from a phone", async ({ page }) => {
  // SCRAPLINE, and Tomino (played with the keyboard).
  for (const slug of ["scrapline", "tomino"]) {
    await page.goto(`/games/${slug}`);
    await expect(page.getByTestId("desktop-only").first(), slug).toBeVisible();
    await expect(page.getByTestId(`play-${slug}`), slug).toHaveCount(0);
  }
});

test("a game that supports phones can be played from a phone", async ({ page }) => {
  await page.goto("/games/ring-shift");
  await page.getByTestId("play-ring-shift").click();
  await expect(page.frameLocator('[data-testid="arcade-frame"]').locator("canvas#game")).toBeVisible();
});

test("a Unity game plays on a phone, inside the portal", async ({ page }) => {
  test.setTimeout(240_000);
  // Phones get the ASTC data file and the module whose heap starts at its full size.
  const player = page.frameLocator('[data-testid="arcade-frame"]');
  const modules: string[] = [];
  page.on("request", (r) => {
    if (/\.(wasm|data)/.test(r.url())) modules.push(new URL(r.url()).pathname);
  });
  await page.goto("/games/pizza-panic");
  await page.getByTestId("play-pizza-panic").first().click();
  await expect(page).toHaveURL(/\/arcade\/pizza-panic$/);
  await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-game-state", "ready", { timeout: 150_000 });
  const frame = page.getByTestId("arcade-frame");
  const box = (await frame.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  await page.waitForTimeout(2500);
  const before = await frame.screenshot();
  const canvas = page.frameLocator('[data-testid="arcade-frame"]').locator("#unity-canvas");
  const c = (await canvas.boundingBox())!;
  await page.touchscreen.tap(c.x + c.width * 0.5, c.y + c.height * 0.6);
  await page.waitForTimeout(4000);
  expect(Buffer.compare(before, await frame.screenshot())).not.toBe(0);

  expect(modules.sort()).toEqual(["/pizza-panic/Build/PizzaPanicWebGL.phone.data.br", "/pizza-panic/Build/PizzaPanicWebGL.phone.wasm.br"]);
  // ASTC textures: the heap stays within the 256 MB it starts with.
  expect(Number(await player.locator("html").getAttribute("data-heap"))).toBeLessThanOrEqual(256);
  await expect(player.locator("html")).toHaveAttribute("data-profile", "phone");
  // Rendered at 1.5 device pixels per CSS pixel at most, not the phone's full ratio.
  const ratio = await player.locator("#unity-canvas").evaluate((el: HTMLCanvasElement) => el.width / el.getBoundingClientRect().width);
  expect(ratio).toBeLessThanOrEqual(1.51);
});

test("JellyMerge plays by touch on a phone, inside the portal", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/games/jellymerge");
  await page.getByTestId("play-jellymerge").first().click();
  await expect(page).toHaveURL(/\/arcade\/jellymerge$/);
  await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-game-state", "ready", { timeout: 150_000 });
  const player = page.frameLocator('[data-testid="arcade-frame"]');
  const frame = page.getByTestId("arcade-frame");
  await page.waitForTimeout(3000);
  const before = await frame.screenshot();
  const c = (await player.locator("#unity-canvas").boundingBox())!;
  // Playwright's touchscreen only taps; a swipe is a touch moved through the browser protocol.
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (dx: number, dy: number) => {
    const x = c.x + c.width * 0.5;
    const y = c.y + c.height * 0.7;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + c.width * dx * (i / 8), y: y + c.height * dy * (i / 8) }] });
      await page.waitForTimeout(25);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(2500);
  };
  await swipe(0.25, 0);
  await swipe(0, 0.2);
  expect(Buffer.compare(before, await frame.screenshot())).not.toBe(0);
  await expect(player.locator("html")).toHaveAttribute("data-profile", "phone");
  // A small build: well within what a phone allows, without a phone variant.
  expect(Number(await player.locator("html").getAttribute("data-heap"))).toBeLessThanOrEqual(256);
});

test("Game Surge Studios' games play by touch on a phone", async ({ page }) => {
  test.setTimeout(600_000);
  // The studio panel stand-in comes with stubExternalProducts (beforeEach).
  for (const [slug, taps] of [
    ["emoji-down-the-hill", [[0.5, 0.5], [0.25, 0.7], [0.75, 0.7]]],
    ["shootyclocks", [[0.5, 0.59], [0.5, 0.95]]],
    ["endless-turns", [[0.5, 0.5], [0.5, 0.5]]],
    ["stack-it", [[0.5, 0.5], [0.5, 0.5]]],
    ["bicycles-race", [[0.5, 0.5], [0.5, 0.5]]],
    ["ball-sort", [[0.5, 0.7]]],
    ["rainbow-jump", [[0.5, 0.5], [0.5, 0.5]]],
    ["arrow-escape", [[0.5, 0.6], [0.5, 0.5]]],
    ["color-connect-3d", [[0.5, 0.62]]],
    ["card-stack", [[0.5, 0.79]]],
  ] as const) {
    await page.goto(`/arcade/${slug}`);
    await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-game-state", "ready", { timeout: 150_000 });
    const player = page.frameLocator('[data-testid="arcade-frame"]');
    const frame = page.getByTestId("arcade-frame");
    await page.waitForTimeout(6000);
    const before = await frame.screenshot();
    const c = (await player.locator("#unity-canvas").boundingBox())!;
    for (const [fx, fy] of taps) {
      await page.touchscreen.tap(c.x + c.width * fx, c.y + c.height * fy);
      await page.waitForTimeout(2500);
    }
    expect(Buffer.compare(before, await frame.screenshot()), slug).not.toBe(0);
    await expect(player.locator("html")).toHaveAttribute("data-profile", "phone");
    expect(Number(await player.locator("html").getAttribute("data-heap")), slug).toBeLessThanOrEqual(256);
  }
});

test("a game goes full screen on a phone and comes back", async ({ page }) => {
  await page.goto("/arcade/ring-shift");
  const stage = page.getByTestId("arcade-stage");
  await page.getByTestId("arcade-fullscreen").click();
  await expect(stage).not.toHaveAttribute("data-full", "off");
  // Whichever mode the browser allowed, the game covers the whole screen, header included.
  const box = (await stage.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.y).toBeLessThanOrEqual(0);
  expect(box.height).toBeGreaterThanOrEqual(viewport.height - 1);
  await page.getByTestId("arcade-exit-fullscreen").click();
  await expect(stage).toHaveAttribute("data-full", "off");
  await expect(page.getByTestId("arcade-fullscreen")).toBeVisible();
});

test("without the Fullscreen API (iPhone Safari) the game fills the window", async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ["fullscreenEnabled", "webkitFullscreenEnabled"]) Object.defineProperty(Document.prototype, name, { get: () => false });
  });
  await page.goto("/arcade/ring-shift");
  const stage = page.getByTestId("arcade-stage");
  await page.getByTestId("arcade-fullscreen").click();
  await expect(stage).toHaveAttribute("data-full", "window");
  const box = (await stage.boundingBox())!;
  expect(box.y).toBe(0);
  expect(box.height).toBeGreaterThanOrEqual(page.viewportSize()!.height - 1);
  // Above the site header, not under it.
  expect(await page.evaluate(() => Boolean(document.elementFromPoint(innerWidth / 2, 8)?.closest('[data-testid="arcade-stage"]')))).toBe(true);
  await page.getByTestId("arcade-exit-fullscreen").click();
  await expect(stage).toHaveAttribute("data-full", "off");
});

test("a browser that never answers the full-screen request still gets the full window", async ({ page }) => {
  // Some embedded browsers leave requestFullscreen pending forever.
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => new Promise<void>(() => {});
  });
  await page.goto("/arcade/ring-shift");
  await page.getByTestId("arcade-fullscreen").click();
  await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-full", "window", { timeout: 5000 });
});
