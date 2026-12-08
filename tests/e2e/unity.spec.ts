import { expect, type Page, test } from "@playwright/test";
import { STUDIO_PANEL, stubExternalProducts } from "./helpers";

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

/** A drag from the middle of the lower canvas by (dx, dy), as fractions of the canvas size. */
async function swipe(page: Page, canvas: ReturnType<Page["locator"]>, dx: number, dy: number) {
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width * 0.5;
  const y = box.y + box.height * 0.7;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x + box.width * dx * (i / 8), y + box.height * dy * (i / 8));
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
}

test.describe("Unity games", () => {
  test.setTimeout(240_000);

  for (const g of [
    // "Swipe to start", then a swipe down slides the top jelly onto the bottom one: Level 1 complete.
    { slug: "jellymerge", name: "JellyMerge", steps: [], swipes: [[0.25, 0], [0, 0.2]], panel: true },
    // "Tap to start", then a hop down to the left and one to the right.
    { slug: "emoji-down-the-hill", name: "Emoji Down The Hill", steps: [[0.5, 0.5], [0.25, 0.7], [0.75, 0.7]], swipes: [], panel: true },
    // Endless, then Shoot.
    { slug: "shootyclocks", name: "ShootyClocks", steps: [[0.5, 0.59], [0.5, 0.95]], swipes: [], panel: true },
    // A tap starts the ball rolling, the next one turns it at the corner.
    { slug: "endless-turns", name: "EndlessTurns", steps: [[0.5, 0.5], [0.5, 0.5]], swipes: [], panel: true },
    // Easy on the menu opens an 8 x 8 board.
    { slug: "minesweeping", name: "Minesweeping", steps: [[0.5, 0.42]], swipes: [], panel: true },
    // Tap to start, then drop two blocks.
    { slug: "stack-it", name: "Stack It", steps: [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], swipes: [], panel: true },
    // A tap moves on from the how-to-play screens.
    { slug: "bicycles-race", name: "Bicycles Race", steps: [[0.5, 0.5], [0.5, 0.5]], swipes: [], panel: true },
    // Play opens the Easy / Medium / Hard choice.
    { slug: "ball-sort", name: "Ball Sort", steps: [[0.5, 0.7]], swipes: [], panel: true },
    // Tap to play, then the ball jumps.
    { slug: "rainbow-jump", name: "Rainbow Jump", steps: [[0.5, 0.5], [0.5, 0.5]], swipes: [], panel: true },
    // Play opens the well; its framework runs from its own URL (frameworkFromBlob in player.js).
    { slug: "tomino", name: "Tomino", steps: [[0.5, 0.55]], swipes: [], panel: true },
    // Play, then tap the middle arrow: it slides off the board.
    { slug: "arrow-escape", name: "Arrow Escape", steps: [[0.5, 0.6], [0.5, 0.5]], swipes: [], panel: true },
    // Play, then a swipe grows the yellow line (older loader: frameworkFromBlob, gzip build).
    { slug: "color-connect-3d", name: "Color Connect 3D", steps: [[0.5, 0.62]], swipes: [[0.25, 0]], panel: true },
    // Deal puts cards on the stacks.
    { slug: "card-stack", name: "Card Stack", steps: [[0.5, 0.79]], swipes: [], panel: true },
    // Drag a stack from below onto the board.
    { slug: "hexagon-stack", name: "Hexagon Stack", steps: [], swipes: [[0, -0.4]], panel: true },
    // GSS-0041…0049 (2026-12-08). A drag walks the receptionist along the corridor.
    { slug: "perfect-hotel", name: "Perfect Hotel", steps: [], swipes: [[0, -0.2]], panel: true },
    // Play Game opens level 1 (the prisoner and the exit mark).
    { slug: "prison-escape-plan", name: "Prison Escape Plan", steps: [[0.5, 0.89]], swipes: [], panel: true },
    // Play opens the stamp board.
    { slug: "stamp-it", name: "Stamp It", steps: [[0.5, 0.58]], swipes: [], panel: true },
    // Play starts a 15-second round.
    { slug: "war-friends", name: "War Friends", steps: [[0.5, 0.75]], swipes: [], panel: true },
    // Start Run, then the car drives.
    { slug: "zombie-drive", name: "Zombie Drive", steps: [[0.5, 0.88]], swipes: [], panel: true },
    // Battle opens level 1 (Collect the gold).
    { slug: "rescue-hero-2", name: "Rescue Hero 2", steps: [[0.45, 0.71]], swipes: [], panel: true },
    // Go! starts the van on the zigzag road (landscape build).
    { slug: "zigzag-infinite-runner", name: "Zigzag Infinite Runner", steps: [[0.88, 0.88]], swipes: [], panel: true },
    // Tap to play opens the supply crate.
    { slug: "master-gun", name: "Master Gun", steps: [[0.5, 0.67]], swipes: [], panel: true },
  ] as const) {
    test(`${g.name} loads from the games host, starts from its menu and comes back`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      // Calls a build makes to third parties are answered inside the player, never sent: nothing
      // reaches the CSP (JellyMerge polls its developer's Firebase).
      const blocked: string[] = [];
      page.on("console", (m) => {
        if (m.text().includes("Content Security Policy")) blocked.push(m.text());
      });
      // Game Surge Studios' games read their studio's panel (stand-in in helpers.ts); no other game does.
      const panel: string[] = [];
      page.on("request", (r) => {
        if (r.url().startsWith(STUDIO_PANEL)) panel.push(new URL(r.url()).pathname);
      });
      const { frame, canvas } = await launch(page, g.slug);
      const outer = page.frameLocator('[data-testid="arcade-frame"]').locator("html");
      await expect(outer).toHaveAttribute("data-state", "ready");
      await page.waitForTimeout(3000);
      const menu = await frame.screenshot();
      for (const [fx, fy] of g.steps) {
        await tap(page, canvas, fx, fy);
        await page.waitForTimeout(4000);
      }
      for (const [dx, dy] of g.swipes) {
        await swipe(page, canvas, dx, dy);
        await page.waitForTimeout(2500);
      }
      const after = await frame.screenshot();
      expect(Buffer.compare(menu, after), "the screen changed after input").not.toBe(0);
      expect(errors).toEqual([]);
      expect(blocked).toEqual([]);
      if (g.panel) expect(panel.some((p) => p.endsWith("/ServiceStatus.json"))).toBe(true);
      else expect(panel).toEqual([]);

      await page.getByRole("link", { name: new RegExp(`Back to\\s+${g.name}`) }).click();
      await expect(page).toHaveURL(new RegExp(`/games/${g.slug}$`));
      await expect(page.getByRole("heading", { level: 1, name: g.name })).toBeVisible();
    });
  }

  test("full screen shows only the game and returns to the page", async ({ page }) => {
    const { frame } = await launch(page, "jellymerge");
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

  test("a game that pauses without focus keeps drawing in full screen", async ({ page }) => {
    // Tomino (like Ball Sort) stops drawing while its window is not focused. The Full screen
    // button takes the focus, and the canvas, cleared by its new size, stayed black.
    await launch(page, "tomino");
    const game = page.frameLocator('[data-testid="arcade-frame"]').locator("html");
    await game.evaluate(() => {
      const w = window as unknown as { __draws: number };
      w.__draws = 0;
      for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
        const proto = P as unknown as Record<string, (...a: unknown[]) => unknown>;
        for (const m of ["drawArrays", "drawElements"]) {
          const original = proto[m]!;
          proto[m] = function (this: unknown, ...a: unknown[]) {
            w.__draws++;
            return original.apply(this, a);
          };
        }
      }
    });
    await page.getByTestId("arcade-fullscreen").click();
    await expect(page.getByTestId("arcade-stage")).not.toHaveAttribute("data-full", "off");
    await page.waitForTimeout(1500);
    const reset = () => game.evaluate(() => ((window as unknown as { __draws: number }).__draws = 0));
    await reset();
    await page.waitForTimeout(1500);
    expect(await game.evaluate(() => document.hasFocus())).toBe(true);
    expect(await game.evaluate(() => (window as unknown as { __draws: number }).__draws)).toBeGreaterThan(0);
    await page.getByTestId("arcade-exit-fullscreen").click();
    await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-full", "off");
    await reset();
    await page.waitForTimeout(1500);
    expect(await game.evaluate(() => (window as unknown as { __draws: number }).__draws)).toBeGreaterThan(0);
  });

  test("the frame keeps the game's shape and fits the window", async ({ page }) => {
    const { frame } = await launch(page, "jellymerge");
    const box = (await frame.boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(900);
    expect(box.width / box.height).toBeCloseTo(480 / 848, 1);
  });

  test("the games host serves the builds the way Unity needs", async ({ request }) => {
    const wasm = await request.head(`${GAMES}/minesweeping/Build/GSS-0005%20Minesweeping.wasm.br`);
    expect(wasm.status()).toBe(200);
    expect(wasm.headers()["content-encoding"]).toBe("br");
    expect(wasm.headers()["content-type"]).toBe("application/wasm");
    // DominoBreak and Pizza Panic were removed from Rfun (2026-12-04): the host no longer serves them.
    for (const gone of ["dominobreak/Build/Dominos.wasm", "pizza-panic/Build/PizzaPanicWebGL.wasm.br"]) {
      expect((await request.head(`${GAMES}/${gone}`)).status(), gone).toBe(404);
    }
    const player = await request.get(`${GAMES}/player.html?game=jellymerge`);
    const csp = player.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).toContain(`connect-src 'self' data: blob: ${STUDIO_PANEL};`);
    expect(csp).toContain("frame-ancestors 'self' http://localhost:3100");
    expect((await request.get(`${GAMES}/..%2f..%2fpackage.json`)).status()).toBeGreaterThanOrEqual(400);
    // Stored Brotli-compressed by us (came uncompressed): served as br with Unity's own type.
    for (const path of ["minesweeping/Build/GSS-0005%20Minesweeping.wasm.br", "bicycles-race/Build/GSS-0008%20BicyclesRace.data.br"]) {
      const br = await request.head(`${GAMES}/${path}`);
      expect(br.status(), path).toBe(200);
      expect(br.headers()["content-encoding"], path).toBe("br");
    }
    const gz = await request.head(`${GAMES}/jellymerge/Build/GSS-0001%20JellyMerge.wasm.gz`);
    expect(gz.status()).toBe(200);
    expect(gz.headers()["content-encoding"]).toBe("gzip");
    expect(gz.headers()["content-type"]).toBe("application/wasm");
    for (const path of ["emoji-down-the-hill/Build/EmojiDownToHill_Webgl.wasm.gz", "shootyclocks/Build/ShootyClocks_Webgl.wasm.gz"]) {
      const res = await request.head(`${GAMES}/${path}`);
      expect(res.status(), path).toBe(200);
      expect(res.headers()["content-encoding"], path).toBe("gzip");
    }
  });
});
