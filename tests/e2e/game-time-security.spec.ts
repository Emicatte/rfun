import { createHmac } from "node:crypto";
import { type BrowserContext, expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * Security checks of the game-time API over HTTP, with test accounts on the local dev stack only.
 * Game time is metered here only with the opt-in cookie (development), so "feature off" is the
 * same server without it.
 */
const ORIGIN = "http://localhost:3100";
const meter = (c: BrowserContext) => c.addCookies([{ name: "rworld_game_time", value: "1", url: ORIGIN }]);
const run = Date.now().toString(36);
const json = { "content-type": "application/json" };

test.describe.configure({ mode: "serial" });

test("feature off: every game-time endpoint answers 404, the site works", async ({ request }) => {
  for (const [method, path] of [
    ["GET", "/api/game-time"],
    ["POST", "/api/game-time/sessions"],
    ["POST", "/api/game-time/sessions/00000000-0000-4000-8000-000000000000/heartbeat"],
  ] as const) {
    const res = await request.fetch(path, { method, headers: { origin: ORIGIN, ...json }, data: method === "POST" ? { game: "ring-shift" } : undefined });
    expect(res.status(), `${method} ${path}`).toBe(404);
  }
  expect((await request.get("/games")).status()).toBe(200);
  expect((await request.get("/game-time")).status()).toBe(404);
});

test("signed out (feature on): 401; cross-origin: 403", async ({ context, request }) => {
  await meter(context);
  const anon = await context.request.post("/api/game-time/sessions", { headers: { origin: ORIGIN, ...json }, data: { game: "ring-shift" } });
  expect(anon.status()).toBe(401);
  const cross = await context.request.post("/api/game-time/sessions", { headers: { origin: "https://evil.example", ...json }, data: { game: "ring-shift" } });
  expect(cross.status()).toBe(403);
  const noOrigin = await context.request.post("/api/game-time/sessions", { headers: json, data: { game: "ring-shift" } });
  expect(noOrigin.status()).toBe(403);
  void request;
});

test("another user's session: same 404 as a missing one, nothing changes", async ({ browser }) => {
  const a = await browser.newContext();
  const b = await browser.newContext();
  await meter(a);
  await meter(b);
  const pa = await a.newPage();
  const pb = await b.newPage();
  await signIn(pa, `sec-a-${run}@dev.rworld.test`);
  await signIn(pb, `sec-b-${run}@dev.rworld.test`);
  expect((await pa.request.post("/api/dev/game-time", { data: { amountMinor: "100" }, headers: { origin: ORIGIN } })).status()).toBe(200);
  const start = await pa.request.post("/api/game-time/sessions", { headers: { origin: ORIGIN, ...json }, data: { game: "ring-shift" } });
  expect(start.status()).toBe(201);
  const { session, src } = await start.json();
  expect(start.headers()["cache-control"]).toContain("no-store");
  // Embedded games get a play grant too (src/proxy.ts checks it on game.js).
  expect(src).toMatch(/^\/embed\/ring-shift\/index\.html\?grant=[\w-]+\.[\w-]+$/);
  const grant = decodeURIComponent(new URL(src, ORIGIN).searchParams.get("grant")!);
  expect((await pa.request.get(`/embed/ring-shift/game.js?grant=${encodeURIComponent(grant)}`)).status()).toBe(200);
  expect((await pa.request.get("/embed/ring-shift/game.js")).status()).toBe(403);
  expect((await pa.request.get("/embed/ring-shift/game.js?grant=forged.value")).status()).toBe(403);
  for (const action of ["ready", "heartbeat", "pause", "resume", "end"]) {
    const res = await pb.request.post(`/api/game-time/sessions/${session.id}/${action}`, { headers: { origin: ORIGIN } });
    expect(res.status(), action).toBe(404);
  }
  // Still pending, untouched: A can make it ready.
  const ready = await pa.request.post(`/api/game-time/sessions/${session.id}/ready`, { headers: { origin: ORIGIN } });
  expect((await ready.json()).session.status).toBe("active");
  // B cannot start A's game time either: B has none.
  expect((await pb.request.post("/api/game-time/sessions", { headers: { origin: ORIGIN, ...json }, data: { game: "ring-shift" } })).status()).toBe(402);
  // Bad input is refused before any lookup.
  expect((await pa.request.post("/api/game-time/sessions/not-a-uuid/end", { headers: { origin: ORIGIN } })).status()).toBe(404);
  expect((await pa.request.post(`/api/game-time/sessions/${session.id}/explode`, { headers: { origin: ORIGIN } })).status()).toBe(404);
  expect((await pa.request.post("/api/game-time/sessions", { headers: { origin: ORIGIN, ...json }, data: { game: "../../etc" } })).status()).toBe(400);
  // Titles that are not metered cannot get a session (SCRAPLINE, Rfun Studio).
  await pa.request.post(`/api/game-time/sessions/${session.id}/end`, { headers: { origin: ORIGIN } });
  expect((await pa.request.post("/api/game-time/sessions", { headers: { origin: ORIGIN, ...json }, data: { game: "scrapline" } })).status()).toBe(404);
  expect((await pa.request.post("/api/game-time/sessions", { headers: { origin: ORIGIN, ...json }, data: { game: "rfun" } })).status()).toBe(404);
  await a.close();
  await b.close();
});

test("the browser cannot credit itself: the body of an action is ignored, credits need a partner signature", async ({ context, page }) => {
  await meter(context);
  await signIn(page, `sec-c-${run}@dev.rworld.test`);
  // An amount sent by the browser to the session API changes nothing.
  const start = await page.request.post("/api/game-time/sessions", { headers: { origin: ORIGIN, ...json }, data: { game: "ring-shift", seconds: 999999, amountMinor: "100000" } });
  expect(start.status()).toBe(402);
  // Partner endpoint: unsigned, wrongly signed, stale → 401; unknown partner → 404.
  const body = JSON.stringify({ partnerId: "mock", kind: "credit", externalTransactionId: `x-${run}`, externalUserId: "u", amountMinor: "100000", currency: "USD", occurredAt: new Date().toISOString() });
  const post = (headers: Record<string, string>) => page.request.post("/api/game-time/partners/mock/events", { headers: { ...json, ...headers }, data: body });
  expect((await post({})).status()).toBe(401);
  const t = Math.floor(Date.now() / 1000);
  const sign = (secret: string, ts: number) => `t=${ts},v1=${createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex")}`;
  expect((await post({ "rw-signature": sign("not-the-secret-0000000000000000000000", t) })).status()).toBe(401);
  expect((await post({ "rw-signature": sign("mock-partner-secret-for-development-only-0000", t - 3600) })).status()).toBe(401);
  expect((await page.request.post("/api/game-time/partners/acme/events", { headers: json, data: body })).status()).toBe(404);
  // The development credit route refuses other origins.
  expect((await page.request.post("/api/dev/game-time", { data: { amountMinor: "100" }, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  // Still nothing to play with.
  expect((await (await page.request.get("/api/game-time")).json()).availableSeconds).toBe(0);
});
