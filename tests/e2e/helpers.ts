import type { Page } from "@playwright/test";

export const SCRAPLINE = "https://2dgame-8ds5.vercel.app";
export const RFUN = "https://rframe.vercel.app";

/** Stand-in pages for the external products, so tests never depend on their uptime. */
export async function stubExternalProducts(page: Page) {
  for (const [origin, name] of [
    [SCRAPLINE, "SCRAPLINE"],
    [RFUN, "Rfun"],
  ] as const) {
    await page.route(`${origin}/**`, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>${name} (stub)</title><h1>${name} stub</h1>` }),
    );
  }
}

export async function signIn(page: Page, login: string) {
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await page.waitForURL(/localhost:4400/);
  await page.locator('input[name="login"]').fill(login);
  await page.locator('input[name="password"]').fill("any");
  await page.getByRole("button", { name: "Sign-in" }).click();
  const consent = page.getByRole("button", { name: "Continue" });
  if (await consent.isVisible({ timeout: 3000 }).catch(() => false)) await consent.click();
  await page.waitForURL(/localhost:3100/);
}
