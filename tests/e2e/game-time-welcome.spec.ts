import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * The temporary welcome credit (GAME_TIME_WELCOME_SECONDS). Run on its own, with the server started
 * with the credit on: E2E_WELCOME_SECONDS=600 npx playwright test game-time-welcome --project=desktop
 */
test.skip(!process.env.E2E_WELCOME_SECONDS, "needs E2E_WELCOME_SECONDS=600");

const run = Date.now().toString(36);
const meter = (context: BrowserContext) => context.addCookies([{ name: "rworld_game_time", value: "1", url: "http://localhost:3100" }]);

/** Follows a sign-in round trip at the development identity provider back to the portal. */
async function backFromIdp(page: Page) {
  for (let i = 0; i < 10 && !/localhost:3100/.test(page.url()); i++) {
    const consent = page.getByRole("button", { name: "Continue" });
    if (await consent.isVisible({ timeout: 1000 }).catch(() => false)) await consent.click();
    await page.waitForTimeout(300);
  }
  await page.waitForURL(/localhost:3100/);
}

test("unverified e-mail: the page says why the free time is missing", async ({ page, context }) => {
  await meter(context);
  await signIn(page, `gt-welcome-unverified-${run}@dev.rworld.test`);
  await page.goto("/game-time");
  await expect(page.getByTestId("game-time-page-balance")).toHaveText("0s");
  const box = page.getByTestId("welcome-credit");
  await expect(box).toHaveAttribute("data-verified", "no");
  await expect(box).toContainText("Confirm your e-mail address first");
  await expect(page.getByTestId("welcome-not-verified")).toHaveCount(0);
  await box.getByRole("link", { name: "I've confirmed my e-mail" }).click();
  await backFromIdp(page);
  await expect(page).toHaveURL(/\/game-time\?welcome=1$/);
  await expect(page.getByTestId("welcome-not-verified")).toContainText("not confirmed yet");
  await expect(page.getByTestId("game-time-page-balance")).toHaveText("0s");
  await expect(page.getByTestId("welcome-received")).toHaveCount(0);
});

test("verified e-mail: the free time arrives once, at sign-in", async ({ page, context }) => {
  await meter(context);
  await signIn(page, `gt-welcome-${run}@dev.rworld.test`);
  await page.goto("/game-time");
  await expect(page.getByTestId("game-time-page-balance")).toHaveText("10m 00s");
  await expect(page.getByTestId("welcome-credit")).toHaveCount(0);
  await page.goto("/profile");
  await expect(page.getByText("Promotional credit").first()).toBeVisible();
  // Signing in again does not credit it twice.
  await page.goto(`/auth/login?returnTo=${encodeURIComponent("/game-time?welcome=1")}`);
  await backFromIdp(page);
  await expect(page.getByTestId("game-time-page-balance")).toHaveText("10m 00s");
  await expect(page.getByTestId("welcome-received")).toContainText("You received 10m 00s");
});
