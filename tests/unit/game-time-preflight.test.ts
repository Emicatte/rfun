import { afterEach, describe, expect, it, vi } from "vitest";
import { checkGamesHost, PROBE_GAME } from "@/server/game-time/preflight";
// @ts-expect-error plain JavaScript module of the games host (no type declarations)
import { checkRequest } from "../../games-host/grant.mjs";

const SECRET = "portal-and-games-host-share-this-secret-0123456789";
const portal = { GAMES_HOST_URL: "https://games.test", GAME_GRANT_SECRET: SECRET };

/** The games host as deployed: its grant check (grant.mjs), then a static 404 (the probe file does not exist). */
function gamesHost(env: Record<string, string | undefined>) {
  const seen: string[] = [];
  const fetchImpl = vi.fn(async (url: string) => {
    seen.push(url);
    const refused = await checkRequest(new URL(url), env);
    return new Response(refused ? `Play grant ${refused.reason}` : "NOT_FOUND", { status: refused ? refused.status : 404 });
  });
  return { fetchImpl, seen };
}

describe("games-host preflight (game time is switched on only if the games host enforces grants)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("passes when the games host requires grants and shares the portal's secret", async () => {
    const h = gamesHost({ GAME_GRANT_SECRET: SECRET, GAME_GRANT_REQUIRED: "1" });
    expect(await checkGamesHost(portal, h.fetchImpl)).toEqual({ ok: true });
    expect(h.seen[0]).toBe(`https://games.test/${PROBE_GAME}/Build/preflight.framework.js`);
    expect(h.seen[1]).toMatch(/\?grant=/);
  });

  it("fails when the games host serves engine files to anyone (GAME_GRANT_REQUIRED missing)", async () => {
    const h = gamesHost({ GAME_GRANT_SECRET: SECRET });
    expect(await checkGamesHost(portal, h.fetchImpl)).toEqual({ ok: false, reason: "unprotected", status: 404 });
    const none = gamesHost({});
    expect(await checkGamesHost(portal, none.fetchImpl)).toMatchObject({ ok: false, reason: "unprotected" });
  });

  it("fails when the games host requires grants but has no usable secret", async () => {
    const h = gamesHost({ GAME_GRANT_REQUIRED: "1", GAME_GRANT_SECRET: "short" });
    expect(await checkGamesHost(portal, h.fetchImpl)).toEqual({ ok: false, reason: "misconfigured", status: 503 });
  });

  it("fails when the two projects have different secrets", async () => {
    const h = gamesHost({ GAME_GRANT_REQUIRED: "1", GAME_GRANT_SECRET: "a-different-secret-on-the-games-host-0123456789" });
    expect(await checkGamesHost(portal, h.fetchImpl)).toEqual({ ok: false, reason: "secret_mismatch", status: 403 });
  });

  it("fails when the games host cannot be reached or is behind deployment protection", async () => {
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await checkGamesHost(portal, down)).toEqual({ ok: false, reason: "unreachable" });
    const sso = vi.fn(async () => new Response("Authentication Required", { status: 401 }));
    expect(await checkGamesHost(portal, sso)).toEqual({ ok: false, reason: "deployment_protection", status: 401 });
    // Seen on Vercel (2026-12-05): protected previews redirect to the sign-in page instead.
    const redirect = vi.fn(async () => new Response(null, { status: 302, headers: { location: "https://vercel.com/sso-api?url=x" } }));
    expect(await checkGamesHost(portal, redirect)).toEqual({ ok: false, reason: "deployment_protection", status: 302 });
  });

  it("sends the staging protection bypass only when one is configured", async () => {
    const h = gamesHost({ GAME_GRANT_SECRET: SECRET, GAME_GRANT_REQUIRED: "1" });
    await checkGamesHost({ ...portal, GAMES_HOST_BYPASS: "bypass-value" }, h.fetchImpl);
    expect((h.fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toEqual({ "x-vercel-protection-bypass": "bypass-value" });
    const plain = gamesHost({ GAME_GRANT_SECRET: SECRET, GAME_GRANT_REQUIRED: "1" });
    await checkGamesHost(portal, plain.fetchImpl);
    expect((plain.fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toEqual({});
  });

  it("fails without a portal secret, before contacting anything", async () => {
    const h = gamesHost({ GAME_GRANT_SECRET: SECRET, GAME_GRANT_REQUIRED: "1" });
    expect(await checkGamesHost({ GAMES_HOST_URL: "https://games.test" }, h.fetchImpl)).toEqual({ ok: false, reason: "misconfigured" });
    expect(h.fetchImpl).not.toHaveBeenCalled();
  });
});
