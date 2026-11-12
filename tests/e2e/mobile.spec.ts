import { expect, test } from "@playwright/test";
import { stubExternalProducts } from "./helpers";

test.beforeEach(async ({ page }) => stubExternalProducts(page));

for (const path of ["/", "/games", "/games/scrapline", "/games/rfun", "/rfun", "/support", "/profile"]) {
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
