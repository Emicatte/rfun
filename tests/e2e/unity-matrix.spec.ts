import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { devices, expect, type Page, test } from "@playwright/test";
import { stubStudioPanel } from "./helpers";

/**
 * Per-build check of what game time relies on, for every Unity build on the games host. Long
 * (about a minute per build), so it runs only on request:
 *   RUN_UNITY_MATRIX=1 npx playwright test tests/e2e/unity-matrix.spec.ts --project=desktop
 * Results go to test-results/unity-matrix.json. Measured in headless Chromium (SwiftShader
 * WebGL); Safari, Firefox and real phones are not covered by this run.
 */
const HOST = "http://localhost:3400";
const run = process.env.RUN_UNITY_MATRIX === "1";

async function gameIds(page: Page): Promise<string[]> {
  const src = await (await page.request.get(`${HOST}/player.js`)).text();
  return [...src.matchAll(/["']?([a-z0-9-]+)["']?:\s*\{[^}]*?dir:\s*"\/([^"]+)\/"/gs)].map((m) => m[1]!);
}

// Counts animation frames and tracks Web Audio contexts, before any game code runs.
// It also counts timers and message events: Emscripten can drive a main loop with any of the three,
// so a paused game must show none of them (a canvas screenshot is not proof: headless Chromium can
// present older buffers of a WebGL canvas that is not drawing at all).
const PROBE = () => {
  const w = window as unknown as { __raf: number; __ctx: AudioContext[]; __input: number; __timers: number; __messages: number };
  w.__raf = 0;
  w.__ctx = [];
  w.__input = 0;
  w.__timers = 0;
  w.__messages = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => ((w.__raf += 1), cb(t)));
  const st = window.setTimeout.bind(window);
  window.setTimeout = ((f: TimerHandler, ms?: number, ...a: unknown[]) => st(typeof f === "function" ? (...x: unknown[]) => ((w.__timers += 1), (f as (...y: unknown[]) => void)(...x)) : f, ms, ...a)) as typeof setTimeout;
  addEventListener("message", () => (w.__messages += 1), true);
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
};

const results: Record<string, unknown>[] = [];

test.describe.configure({ mode: "serial" });
test.skip(!run, "set RUN_UNITY_MATRIX=1");

test("every Unity build: load, ready, real pause (frames, audio, input), resume, offline, release", async ({ browser, page }) => {
  test.setTimeout(60 * 60_000);
  const ids = process.env.UNITY_MATRIX_ONLY ? process.env.UNITY_MATRIX_ONLY.split(",") : await gameIds(page);
  for (const id of ids) {
    const row: Record<string, unknown> = { game: id };
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await context.newPage();
    try {
      await stubStudioPanel(p);
      await p.addInitScript(PROBE);
      const t0 = Date.now();
      await p.goto(`${HOST}/player.html?game=${id}&device=computer`);
      await p.waitForFunction(() => ["ready", "error"].includes(document.documentElement.dataset.state ?? ""), null, { timeout: 120_000 });
      row.state = await p.evaluate(() => document.documentElement.dataset.state);
      row.loadMs = Date.now() - t0;
      if (row.state !== "ready") throw new Error("not ready");
      await p.waitForTimeout(3000);
      const fps = async () => {
        const a = await p.evaluate(() => (window as unknown as { __raf: number }).__raf);
        await p.waitForTimeout(2000);
        return ((await p.evaluate(() => (window as unknown as { __raf: number }).__raf)) - a) / 2;
      };
      const shot = async () => createHash("sha1").update(await p.locator("#unity-canvas").screenshot()).digest("hex").slice(0, 12);
      const audio = () => p.evaluate(() => (window as unknown as { __ctx: AudioContext[] }).__ctx.map((c) => c.state));
      row.fpsRunning = await fps();
      row.audioRunning = await audio();
      const box = (await p.locator("#unity-canvas").boundingBox())!;
      await p.evaluate(() => {
        const w = window as unknown as { __input: number };
        document.getElementById("unity-canvas")!.addEventListener("pointerdown", () => (w.__input += 1));
      });

      // Pause as the portal does (the player accepts it from its parent; here the page is its own parent).
      const ack = p.evaluate(
        () =>
          new Promise((resolve) => {
            addEventListener("message", (e) => e.data?.type === "rworld:paused" && resolve(e.data));
            postMessage({ type: "rworld:pause" }, "*");
            setTimeout(() => resolve({ local: true, paused: document.documentElement.dataset.paused === "1" }), 500);
          }),
      );
      row.pauseAck = await ack;
      await p.waitForTimeout(500);
      const work = () => p.evaluate(() => { const w = window as unknown as { __raf: number; __timers: number; __messages: number }; return w.__raf + w.__timers + w.__messages; });
      const w0 = await work();
      row.fpsPaused = await fps();
      row.jsCallbacksWhilePaused = (await work()) - w0; // frames + timers + messages in 2 s
      const a = await shot();
      await p.waitForTimeout(1500);
      row.samePixels = a === (await shot()); // informational only (see PROBE)
      row.audioPaused = await audio();
      await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      row.inputWhilePaused = await p.evaluate(() => (window as unknown as { __input: number }).__input);

      await p.evaluate(() => postMessage({ type: "rworld:resume" }, "*"));
      await p.waitForTimeout(800);
      row.fpsResumed = await fps();
      row.audioResumed = await audio();
      await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      row.inputAfterResume = await p.evaluate(() => (window as unknown as { __input: number }).__input);
      row.sameInstance = (await p.evaluate(() => document.documentElement.dataset.state)) === "ready";

      // Offline for 6 s while running: the game must keep running (the portal decides what to do).
      await context.setOffline(true);
      row.fpsOffline = await fps();
      await p.waitForTimeout(2000);
      row.stateOffline = await p.evaluate(() => document.documentElement.dataset.state);
      await context.setOffline(false);

      // Release: load the same build in an iframe, remove it, collect garbage, compare counters.
      const cdp = await context.newCDPSession(p);
      await cdp.send("Performance.enable");
      // The games host may only be framed by the portal (CSP frame-ancestors), so the portal hosts it.
      await p.goto("http://localhost:3100/support");
      const metric = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        const m = (await cdp.send("Performance.getMetrics")).metrics;
        const get = (n: string) => m.find((x) => x.name === n)?.value ?? 0;
        return { frames: get("Frames"), documents: get("Documents"), heapMB: Math.round(get("JSHeapUsedSize") / 1e6) };
      };
      const before = await metric();
      await p.evaluate((src) => {
        const w = window as unknown as { __frameState?: string };
        addEventListener("message", (e) => e.data?.type === "rworld:frame" && (w.__frameState = e.data.state));
        const f = document.createElement("iframe");
        f.src = src;
        f.id = "g";
        f.style.cssText = "width:800px;height:600px";
        document.body.append(f);
      }, `${HOST}/player.html?game=${id}&device=computer`);
      await p.waitForFunction(() => (window as unknown as { __frameState?: string }).__frameState === "ready", null, { timeout: 120_000 });
      const loaded = await metric();
      await p.evaluate(() => document.getElementById("g")!.remove());
      await p.waitForTimeout(1000);
      const after = await metric();
      row.release = { before, loaded, after, framesReleased: after.frames <= before.frames, documentsReleased: after.documents <= before.documents };
    } catch (err) {
      row.error = (err as Error).message.split("\n")[0];
    } finally {
      await context.close();
    }

    // Mobile emulation: load and pause only (touch, small screen, phone build where there is one).
    const mobile = await browser.newContext({ ...devices["Pixel 7"] });
    const m = await mobile.newPage();
    try {
      await stubStudioPanel(m);
      await m.addInitScript(PROBE);
      await m.goto(`${HOST}/player.html?game=${id}`);
      await m.waitForFunction(() => ["ready", "error"].includes(document.documentElement.dataset.state ?? ""), null, { timeout: 120_000 });
      row.mobileState = await m.evaluate(() => document.documentElement.dataset.state);
      if (row.mobileState === "ready") {
        await m.evaluate(() => postMessage({ type: "rworld:pause" }, "*"));
        await m.waitForTimeout(600);
        const r0 = await m.evaluate(() => (window as unknown as { __raf: number }).__raf);
        await m.waitForTimeout(1500);
        row.mobilePausedFrames = (await m.evaluate(() => (window as unknown as { __raf: number }).__raf)) - r0;
      }
    } catch (err) {
      row.mobileError = (err as Error).message.split("\n")[0];
    } finally {
      await mobile.close();
    }
    results.push(row);
    console.log(JSON.stringify(row));
    writeFileSync("test-results/unity-matrix.json", JSON.stringify(results, null, 1));
  }
  expect(results.length).toBe(ids.length);
});
