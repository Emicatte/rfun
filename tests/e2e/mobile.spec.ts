import { expect, test } from "@playwright/test";
import { stubExternalProducts } from "./helpers";

test.beforeEach(async ({ page }) => stubExternalProducts(page));

for (const path of ["/", "/games", "/games/scrapline", "/games/pizza-panic", "/games/dominobreak", "/games/rfun", "/rfun", "/support", "/profile"]) {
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
  await page.goto("/games/scrapline");
  await expect(page.getByTestId("desktop-only").first()).toBeVisible();
  await expect(page.getByTestId("play-scrapline")).toHaveCount(0);
});

test("a game that supports phones can be played from a phone", async ({ page }) => {
  await page.goto("/games/ring-shift");
  await page.getByTestId("play-ring-shift").click();
  await expect(page.frameLocator('[data-testid="arcade-frame"]').locator("canvas#game")).toBeVisible();
});

test("a Unity game plays on a phone, inside the portal", async ({ page }) => {
  test.setTimeout(240_000);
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
});
