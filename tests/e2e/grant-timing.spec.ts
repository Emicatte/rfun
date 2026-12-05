import { type CDPSession, expect, test } from "@playwright/test";
import { signIn, stubStudioPanel } from "./helpers";

/**
 * How long a play grant has to live: the time from the moment the portal signs it (the session
 * start response) to the moment the browser asks the games host for the engine file, on emulated
 * networks. The grant is checked once, when that request starts; a download already under way is
 * not cut when the grant expires. Chromium only (network emulation through DevTools). On request:
 *   RUN_GRANT_TIMING=1 npx playwright test tests/e2e/grant-timing.spec.ts --project=desktop
 * Results are printed as JSON lines ("grant-timing").
 */
const GAMES = (process.env.GRANT_TIMING_GAMES ?? "puzzle-match,tile-match,arrow-escape").split(",");
// kbit/s and round-trip time; "slow-3g" is DevTools' old Slow 3G preset.
const NETWORKS = {
  unthrottled: null,
  "fast-4g": { down: 9_000, up: 1_500, rtt: 60 },
  "slow-4g": { down: 1_600, up: 750, rtt: 150 },
  "slow-3g": { down: 400, up: 400, rtt: 400 },
} as const;
const run = Date.now().toString(36);

async function throttle(cdp: CDPSession, n: (typeof NETWORKS)[keyof typeof NETWORKS]) {
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: n?.rtt ?? 0,
    downloadThroughput: n ? (n.down * 1000) / 8 : -1,
    uploadThroughput: n ? (n.up * 1000) / 8 : -1,
  });
}

test.describe.configure({ mode: "serial" });
test.skip(!process.env.RUN_GRANT_TIMING, "set RUN_GRANT_TIMING=1");

for (const [net, conditions] of Object.entries(NETWORKS)) {
  for (const game of GAMES) {
    test(`${game} on ${net}: grant signed → engine requested`, async ({ page, context, browserName }) => {
      test.skip(browserName !== "chromium", "network emulation needs Chromium");
      test.setTimeout(600_000);
      await context.addCookies([{ name: "rworld_game_time", value: "1", url: "http://localhost:3100" }]);
      await stubStudioPanel(page);
      await signIn(page, `gt-${game}-${net}-${run}@dev.rworld.test`);
      expect((await page.request.post("/api/dev/game-time", { data: { amountMinor: "100" }, headers: { origin: "http://localhost:3100" } })).status()).toBe(200);
      const cdp = await context.newCDPSession(page);
      await throttle(cdp, conditions);

      const t: Record<string, number> = {};
      const engine: { range: boolean; status: number; at: number }[] = [];
      page.on("response", (r) => {
        if (r.url().includes("/api/game-time/sessions") && r.request().method() === "POST" && !t.granted) t.granted = Date.now();
      });
      page.on("request", (r) => {
        if (r.url().includes(".framework.js")) {
          t.engineRequested ??= Date.now();
          engine.push({ range: Boolean(r.headers()["range"]), status: 0, at: Date.now() });
        }
      });
      page.on("requestfinished", async (r) => {
        if (r.url().includes(".framework.js")) {
          t.engineLoaded ??= Date.now();
          const res = await r.response();
          if (engine.length) engine[engine.length - 1]!.status = res?.status() ?? 0;
        }
      });
      await page.goto(`/arcade/${game}`);
      // The grant only matters until the engine file is requested; on slow networks the rest of the
      // build (tens of MB) is not waited for.
      await expect.poll(() => t.engineLoaded ?? 0, { timeout: 300_000 }).toBeGreaterThan(0);
      if (!conditions || conditions.down >= 9_000) {
        await expect(page.getByTestId("arcade-stage")).toHaveAttribute("data-game-state", "ready", { timeout: 300_000 });
        t.ready = Date.now();
      }
      const result = {
        game,
        network: net,
        grantToEngineRequestMs: t.engineRequested! - t.granted!,
        grantToEngineLoadedMs: t.engineLoaded! - t.granted!,
        grantToReadyMs: t.ready ? t.ready - t.granted! : null,
        engineRequests: engine.length,
        rangeRequests: engine.filter((e) => e.range).length,
        engineStatuses: engine.map((e) => e.status),
        // Every engine request, in ms after the grant was signed: the grant must still be valid for the last one.
        engineRequestsAtMs: engine.map((e) => e.at - t.granted!),
      };
      console.log("grant-timing", JSON.stringify(result));
      expect(result.engineRequests).toBeGreaterThan(0);
    });
  }
}
