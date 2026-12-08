import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { signIn, stubStudioPanel } from "./helpers";

/**
 * Game time end to end: real dev server, dev identity provider, games host checking play grants,
 * credits through the mock partner and the real signed partner endpoint. Metering is switched on
 * for these tests only (opt-in cookie).
 */
const meter = (context: BrowserContext) => context.addCookies([{ name: "rworld_game_time", value: "1", url: "http://localhost:3100" }]);

/** Credits game time to the signed-in user through the mock partner (amount in US cents; 1 USD = 60 s). */
async function topUp(page: Page, amountMinor: string) {
  const res = await page.request.post("/api/dev/game-time", { data: { amountMinor }, headers: { origin: "http://localhost:3100" } });
  expect(res.status()).toBe(200);
  expect((await res.json()).result).toBe("credited");
}

/** "2h 05m 09s", "5m 09s" or "9s" → seconds (the display shows only the units it needs). */
const seconds = (text: string) => {
  const m = /(?:(\d+)h )?(?:(\d+)m )?(\d+)s/.exec(text)!;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3]);
};

test.describe.configure({ mode: "serial" });

// Fresh accounts on every run (retries rerun the whole serial group with a new id).
const run = Date.now().toString(36);
const who = (name: string) => `gt-${name}-${run}@dev.rworld.test`;

test("signed out: the game asks for sign-in and loads nothing", async ({ page, context }) => {
  await meter(context);
  await page.goto("/arcade/ring-shift");
  await expect(page.getByTestId("game-sign-in")).toBeVisible();
  await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
});

test("no time: the game does not start, the dialog offers the way out, the site stays usable", async ({ page, context }) => {
  await meter(context);
  await signIn(page, who("empty"));
  await page.goto("/arcade/ring-shift");
  const dialog = page.getByTestId("no-time-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading")).toHaveText("No game time remaining");
  await expect(dialog).toContainText("You have used all your available game time. Add more game time to continue playing.");
  // Direct purchases are off here (GAME_TIME_PURCHASES unset): no "Buy" promise, the page explains.
  await expect(dialog.getByRole("link", { name: "Add game time" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Buy Game Time" })).toHaveCount(0);
  await expect(dialog.getByRole("link", { name: "Back to Games" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Partner Top-Up" })).toHaveCount(0); // not configured
  await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
  await expect(page.getByTestId("arcade-fullscreen")).toHaveCount(0);
  await dialog.getByRole("link", { name: "Back to Games" }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByTestId("game-time-badge")).toHaveText(/(^|\s)0s$/);
  await page.goto("/profile");
  await expect(page.getByTestId("game-time-history")).toContainText("No game time movements yet.");
  await page.goto("/game-time");
  await expect(page.getByTestId("purchase-unavailable")).toContainText("not available yet");
});

test("plays, counts down from the server's figure, pauses for real and records the time played", async ({ page, context }) => {
  await meter(context);
  await signIn(page, who("player"));
  await topUp(page, "200"); // $2 = 2 minutes
  await page.goto("/games");
  await expect(page.getByTestId("game-time-badge")).toContainText("2m 00s");
  await page.goto("/arcade/ring-shift");
  const left = page.getByTestId("game-time-left");
  await expect(left).toHaveAttribute("data-phase", "running");
  await page.waitForTimeout(4500);
  const after = seconds((await left.textContent())!);
  expect(after).toBeLessThanOrEqual(116);
  expect(after).toBeGreaterThanOrEqual(110);
  await expect(page.getByTestId("game-time-badge")).toContainText(`${Math.floor(after / 60)}m`);

  // Hidden tab: the game is paused (server stops counting) and resumes only on request.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByTestId("game-paused")).toBeVisible();
  await page.waitForTimeout(1000); // the server's answer replaces the local estimate
  const paused = seconds((await left.textContent())!);
  await page.waitForTimeout(3000);
  expect(seconds((await left.textContent())!)).toBe(paused);
  await page.evaluate(() => Object.defineProperty(document, "hidden", { value: false, configurable: true }));
  await page.getByTestId("game-resume").click();
  await expect(left).toHaveAttribute("data-phase", "running");

  // Leaving ends the session; the time played shows in the profile.
  // Leaving the page sends "end" with keepalive; it may land just after the next page renders.
  await page.goto("/profile");
  const history = page.getByTestId("game-time-history");
  await expect
    .poll(async () => {
      await page.reload();
      return history.textContent();
    })
    .toContain("Played Ring Shift");
  await expect(history).toContainText("Partner credit");
  const available = seconds((await page.getByTestId("game-time-available").textContent())!);
  expect(available).toBeGreaterThan(100);
  expect(available).toBeLessThan(116);
});

// GAME_TIME_IDLE_SECONDS is 12 in these tests (playwright.config.ts).
test("nobody playing: the game pauses itself, and so does a window left in the background", async ({ page, context }) => {
  test.setTimeout(90_000);
  await meter(context);
  await signIn(page, who("idle"));
  await topUp(page, "200");
  await page.goto("/arcade/ring-shift");
  const left = page.getByTestId("game-time-left");
  await expect(left).toHaveAttribute("data-phase", "running");
  // Someone playing (input in the game) keeps it running past the idle time.
  const frame = page.getByTestId("arcade-frame");
  for (let i = 0; i < 4; i++) {
    await frame.click();
    await page.waitForTimeout(4000);
  }
  await expect(left).toHaveAttribute("data-phase", "running");
  // Then nobody: paused, with the reason, and the clock stops.
  await expect(page.getByTestId("game-paused-reason")).toHaveAttribute("data-reason", "idle", { timeout: 20_000 });
  await expect(page.getByTestId("game-paused")).toContainText("Nobody was playing");
  await page.waitForTimeout(1000); // the server's answer replaces the local estimate
  const paused = seconds((await left.textContent())!);
  await page.waitForTimeout(3000);
  expect(seconds((await left.textContent())!)).toBe(paused);
  await page.getByTestId("game-resume").click();
  await expect(left).toHaveAttribute("data-phase", "running");
  // The window in the background (another app in front, the tab itself still visible).
  await page.evaluate(() => {
    document.hasFocus = () => false;
  });
  await expect(page.getByTestId("game-paused-reason")).toHaveAttribute("data-reason", "away", { timeout: 6000 });
});

test("a games-host build reports its input: running while played, paused when left alone", async ({ page, context }) => {
  test.setTimeout(150_000);
  await meter(context);
  await stubStudioPanel(page);
  await signIn(page, who("unity-idle"));
  await topUp(page, "500");
  await page.goto("/arcade/tile-match");
  await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-game-state", "ready", { timeout: 90_000 });
  const left = page.getByTestId("game-time-left");
  await expect(left).toHaveAttribute("data-phase", "running");
  const box = (await page.getByTestId("arcade-frame").boundingBox())!;
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * (0.3 + i * 0.05));
    await page.waitForTimeout(4000);
  }
  await expect(left).toHaveAttribute("data-phase", "running");
  await expect(page.getByTestId("game-paused-reason")).toHaveAttribute("data-reason", "idle", { timeout: 20_000 });
});

test("one session per user: a second tab is told, and can take over", async ({ page, context }) => {
  await meter(context);
  await signIn(page, who("player"));
  await page.goto("/arcade/ring-shift");
  await expect(page.getByTestId("game-time-left")).toHaveAttribute("data-phase", "running");
  const second = await context.newPage();
  await second.goto("/arcade/ring-shift");
  const panel = second.getByTestId("game-session-panel");
  await expect(panel).toHaveAttribute("data-phase", "active_elsewhere");
  await expect(second.getByTestId("arcade-frame")).toHaveCount(0);
  await expect(second.getByTestId("arcade-fullscreen")).toHaveCount(0); // no game on screen to enlarge
  await second.getByTestId("end-other-session").click();
  await expect(second.getByTestId("game-time-left")).toHaveAttribute("data-phase", "running");
  // The first tab learns at its next heartbeat and removes its game.
  await expect(page.getByTestId("game-session-panel")).toHaveAttribute("data-phase", "ended", { timeout: 15_000 });
  await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
  await second.close();
});

test("running out mid-game removes the game and shows the dialog; new time allows a new start", async ({ page, context }) => {
  await meter(context);
  await signIn(page, who("short"));
  await topUp(page, "9"); // 9 cents = 5.4 s → 5 s (never rounded up)
  await page.goto("/arcade/ring-shift");
  await expect(page.getByTestId("game-time-figure")).toHaveText("5s");
  await expect(page.getByTestId("no-time-dialog")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
  await expect(page.getByTestId("game-time-badge")).toHaveText(/(^|\s)0s$/);
  // New credit while the dialog is open: the dialog and the header update, nothing starts by itself.
  await topUp(page, "100");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const dialog = page.getByTestId("no-time-dialog");
  await expect(dialog.getByRole("heading")).toHaveText("You have game time again.");
  await expect(page.getByTestId("game-time-badge")).toContainText("1m 00s");
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
  await dialog.getByTestId("play-again-with-time").click();
  await expect(page.getByTestId("game-time-left")).toHaveAttribute("data-phase", "running");
});

test("the dialog and the game bar speak the player's language (Italian, Arabic)", async ({ page, context }) => {
  await meter(context);
  await signIn(page, who("lang"));
  for (const [lang, title, dir] of [
    ["it", "Tempo di gioco esaurito", "ltr"],
    ["ar", "لم يتبقَّ وقت لعب", "rtl"],
  ] as const) {
    await context.addCookies([{ name: "lang", value: lang, url: "http://localhost:3100" }]);
    await page.goto("/arcade/ring-shift");
    const dialog = page.getByTestId("no-time-dialog");
    await expect(dialog.getByRole("heading")).toHaveText(title);
    await expect(page.locator("html")).toHaveAttribute("dir", dir);
    await expect(dialog).not.toContainText("Buy Game Time");
  }
  await context.addCookies([{ name: "lang", value: "en", url: "http://localhost:3100" }]);
});

test("keyboard: the dialog takes focus and traps it; Escape does not dismiss it", async ({ page, context }) => {
  await meter(context);
  await signIn(page, who("keys"));
  await page.goto("/arcade/ring-shift");
  const dialog = page.getByTestId("no-time-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Add game time" })).toBeFocused();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    // The page behind is inert: focus stays in the dialog (or leaves to the browser's own UI).
    expect(await page.evaluate(() => { const a = document.activeElement; return !a || a === document.body || !!a.closest("[data-testid=no-time-dialog]"); })).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
});

for (const game of ["tile-match", "park-inc"]) {
  test(`a games-host build (${game}) loads with its play grant`, async ({ page, context }) => {
    test.setTimeout(120_000);
    await meter(context);
    await stubStudioPanel(page);
    await signIn(page, who(`unity-${game}`));
    await topUp(page, "500");
    const framework = page.waitForRequest((r) => r.url().includes(".framework.js") && r.url().includes("grant="));
    await page.goto(`/arcade/${game}`);
    await framework;
    await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-game-state", "ready", { timeout: 90_000 });
    await expect(page.getByTestId("game-time-left")).toHaveAttribute("data-phase", "running");
  });
}

test("the games host refuses an engine file with a forged or wrong grant", async ({ request }) => {
  const base = "http://localhost:3400/tile-match/Build/";
  const list = await (await request.get("http://localhost:3400/player.js")).text();
  const file = /"(Build\/[^"]*\.framework\.js[^"]*)"/.exec(list.slice(list.indexOf("tile-match")))![1]!.replace("Build/", "");
  expect((await request.get(`${base}${encodeURIComponent(file)}?grant=forged.grant`)).status()).toBe(403);
  // Without a grant it is still served: GAME_GRANT_REQUIRED is off in development.
  expect((await request.get(`${base}${encodeURIComponent(file)}`)).status()).toBe(200);
});
