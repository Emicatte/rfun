import type { Page } from "@playwright/test";

export const SCRAPLINE = "https://2dgame-8ds5.vercel.app";
export const RFUN = "https://rframe.vercel.app";

export const STUDIO_PANEL = "https://panelstatus-default-rtdb.firebaseio.com";

/**
 * Stand-in for Game Surge Studios' control panel, answering as the live one does (ServiceStatus 0:
 * the game is available; checked on 2026-11-20) and taking play-time saves, so tests neither
 * depend on it nor write to it. The real panel is allowed in production (games-host/headers.mjs).
 */
export async function stubStudioPanel(page: Page) {
  await page.route(`${STUDIO_PANEL}/**`, (route) => {
    const request = route.request();
    const status = new URL(request.url()).pathname.endsWith("/ServiceStatus.json");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: status ? "0" : request.method() === "GET" ? "null" : (request.postData() ?? "null"),
    });
  });
}

/** Stand-in pages for the external products, so tests never depend on their uptime. */
export async function stubExternalProducts(page: Page) {
  await stubStudioPanel(page);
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
