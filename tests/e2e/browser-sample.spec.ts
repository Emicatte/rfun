import { type BrowserContext, expect, type Frame, type Page, test } from "@playwright/test";
import { signIn, stubStudioPanel } from "./helpers";

/**
 * Game time on a sample of Unity builds, in whatever browser the project uses. On request only:
 *   RUN_BROWSER_SAMPLE=1 npx playwright test tests/e2e/browser-sample.spec.ts --project=desktop
 *   npx playwright install firefox webkit
 *   CROSS_BROWSER=1 npx playwright test tests/e2e/browser-sample.spec.ts --project=firefox --project=webkit
 * Per build: load with a play grant, real pause on a hidden tab (no frames, audio suspended, input
 * blocked), resume, full screen, a short network loss, and running out of time. Automated WebKit is
 * not Safari: Safari on macOS and iOS needs the manual procedure (docs/GAME_TIME_MANUAL_TESTS.md).
 */
const SAMPLE = (process.env.BROWSER_SAMPLE ?? "tile-match,arrow-escape,merge-room,ball-sort,rainbow-jump").split(",");
const meter = (context: BrowserContext) => context.addCookies([{ name: "rworld_game_time", value: "1", url: "http://localhost:3100" }]);
const run = Date.now().toString(36);

// Counts animation frames and Web Audio contexts, and input events that reach the game's canvas.
const PROBE = () => {
  if (!location.pathname.endsWith("/player.html")) return;
  const w = window as unknown as { __raf: number; __ctx: AudioContext[]; __canvasInput: number };
  w.__raf = 0;
  w.__ctx = [];
  w.__canvasInput = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => ((w.__raf += 1), cb(t)));
  for (const name of ["AudioContext", "webkitAudioContext"] as const) {
    const Real = (window as unknown as Record<string, typeof AudioContext>)[name];
    if (typeof Real !== "function") continue;
    const Tracked = function (this: unknown, ...a: unknown[]) {
      const c = new (Real as unknown as new (...x: unknown[]) => AudioContext)(...a);
      w.__ctx.push(c);
      return c;
    } as unknown as typeof AudioContext;
    Tracked.prototype = Real.prototype;
    (window as unknown as Record<string, unknown>)[name] = Tracked;
  }
  addEventListener("DOMContentLoaded", () => {
    const c = document.getElementById("unity-canvas");
    for (const t of ["pointerdown", "keydown", "mousedown"]) c?.addEventListener(t, () => (w.__canvasInput += 1));
  });
};

async function gameFrame(page: Page): Promise<Frame> {
  await expect.poll(() => page.frames().some((f) => f.url().includes("player.html")), { timeout: 30_000 }).toBe(true);
  return page.frames().find((f) => f.url().includes("player.html"))!;
}
const frames = async (f: Frame, ms = 1500) => {
  const a = await f.evaluate(() => (window as unknown as { __raf: number }).__raf);
  await new Promise((r) => setTimeout(r, ms));
  return (await f.evaluate(() => (window as unknown as { __raf: number }).__raf)) - a;
};
const audio = (f: Frame) => f.evaluate(() => (window as unknown as { __ctx: AudioContext[] }).__ctx.map((c) => c.state));
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { value: h, configurable: true });
    Object.defineProperty(document, "visibilityState", { value: h ? "hidden" : "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test.describe.configure({ mode: "serial" });
test.skip(!process.env.RUN_BROWSER_SAMPLE && !process.env.CROSS_BROWSER, "set RUN_BROWSER_SAMPLE=1 (Chromium) or CROSS_BROWSER=1");

for (const game of SAMPLE) {
  test(`${game}: grant, real pause, resume, full screen, network loss, out of time`, async ({ page, context, browserName }) => {
    test.setTimeout(240_000);
    await meter(context);
    await stubStudioPanel(page);
    await context.addInitScript(PROBE);
    await signIn(page, `bs-${game}-${browserName}-${run}@dev.rworld.test`);
    // 60 s of game time ($1); the last step lets it run out.
    expect((await page.request.post("/api/dev/game-time", { data: { amountMinor: "100" }, headers: { origin: "http://localhost:3100" } })).status()).toBe(200);

    const framework = page.waitForRequest((r) => r.url().includes(".framework.js") && r.url().includes("grant="));
    await page.goto(`/arcade/${game}`);
    await framework;
    const stage = page.getByTestId("arcade-stage");
    await expect(stage).toHaveAttribute("data-game-state", "ready", { timeout: 120_000 });
    const left = page.getByTestId("game-time-left");
    await expect(left).toHaveAttribute("data-phase", "running");
    const f = await gameFrame(page);
    expect(await frames(f), "frames while running").toBeGreaterThan(0);

    // Hidden tab: paused for real.
    await hide(page, true);
    await expect(page.getByTestId("game-paused")).toBeVisible();
    await page.waitForTimeout(500);
    expect(await frames(f), "frames while paused").toBe(0);
    for (const s of await audio(f)) expect(s, "audio while paused").not.toBe("running");
    // Input sent inside the game's page (not just under the portal's overlay) must not reach the canvas.
    const before = await f.evaluate(() => (window as unknown as { __canvasInput: number }).__canvasInput);
    await f.evaluate(() => {
      const c = document.getElementById("unity-canvas")!;
      c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      c.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(await f.evaluate(() => (window as unknown as { __canvasInput: number }).__canvasInput), "input while paused").toBe(before);

    // Resume.
    await hide(page, false);
    await page.getByTestId("game-resume").click();
    await expect(left).toHaveAttribute("data-phase", "running");
    expect(await frames(f), "frames after resume").toBeGreaterThan(0);

    // Full screen: native, or the full-window fallback; either way the game keeps running.
    await page.getByTestId("arcade-fullscreen").click();
    await expect(page.locator("[data-full]")).not.toHaveAttribute("data-full", "off");
    expect(await frames(f, 1000), "frames in full screen").toBeGreaterThan(0);
    await expect(left, "time left shown in full screen").toBeVisible();
    await page.getByTestId("arcade-exit-fullscreen").click();
    await expect(page.locator("[data-full]")).toHaveAttribute("data-full", "off");

    // A network loss shorter than the lease's slack goes unnoticed: failed heartbeats are retried.
    await context.setOffline(true);
    await page.waitForTimeout(3000);
    await context.setOffline(false);
    await page.waitForTimeout(12_000);
    await expect(left).toHaveAttribute("data-phase", "running");

    // A longer loss: when the lease runs out the game is frozen (no frames); the server closes the
    // session at the lease end, so coming back shows "session closed" and offers a new start.
    await context.setOffline(true);
    await expect(left).toHaveAttribute("data-phase", "reconnecting", { timeout: 20_000 });
    expect(await frames(f), "frames while reconnecting").toBe(0);
    await page.waitForTimeout(3000);
    await context.setOffline(false);
    await expect(page.getByTestId("game-session-panel")).toHaveAttribute("data-phase", "ended", { timeout: 30_000 });
    await page.getByTestId("game-session-panel").getByRole("button").first().click();
    await expect(page.getByTestId("game-time-left")).toHaveAttribute("data-phase", /loading|running/, { timeout: 60_000 });

    // Out of time: the game is removed and the dialog shows.
    await expect(page.getByTestId("no-time-dialog")).toBeVisible({ timeout: 90_000 });
    await expect(page.locator("iframe")).toHaveCount(0);
  });
}
