import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { embedEngineGame, embedGameId, signGrant, verifyGrant } from "@/server/game-time/grant";
import { proxy } from "@/proxy";
// @ts-expect-error plain ES module shared with the games host
import { verifyGrant as hostVerify } from "../../games-host/grant.mjs";

const SECRET = "s".repeat(40);
const now = Math.floor(Date.parse("2026-12-05T12:00:00Z") / 1000);
const at = (s = 0) => new Date((now + s) * 1000);

afterEach(() => vi.unstubAllEnvs());

describe("play grants: one format, two checkers", () => {
  it("the portal's checker and the games host's agree on every case", async () => {
    const good = signGrant({ sessionId: "sess-1", game: "ring-shift" }, SECRET, at());
    const [payload, sig] = good.split(".");
    const cases: [string | null, string, number][] = [
      [good, "ring-shift", now], // valid
      [good, "tile-match", now], // another game
      [good, "ring-shift", now + 301], // expired (5 minutes)
      [`${payload}.${sig!.slice(0, -2)}AA`, "ring-shift", now], // forged signature
      [signGrant({ sessionId: "sess-1", game: "ring-shift" }, "x".repeat(40), at()), "ring-shift", now], // other secret
      ["not-a-grant", "ring-shift", now],
      [`${payload}.${sig}.x`, "ring-shift", now],
      ["", "ring-shift", now],
      [null, "ring-shift", now],
    ];
    for (const [g, game, t] of cases) {
      const a = verifyGrant(g, game, SECRET, t);
      const b = await hostVerify(g, game, SECRET, t);
      expect(a, String(g)).toEqual(b);
    }
    expect(verifyGrant(good, "ring-shift", SECRET, now)).toEqual({ ok: true, session: "sess-1" });
  });

  it("a grant stays valid until it expires, even if its session has ended (it only opens the download)", () => {
    const g = signGrant({ sessionId: "ended-session", game: "tile-match" }, SECRET, at());
    // Nothing in the grant can know the session ended; the session API refuses every action on it.
    expect(verifyGrant(g, "tile-match", SECRET, now + 299)).toMatchObject({ ok: true });
    expect(verifyGrant(g, "tile-match", SECRET, now + 301)).toMatchObject({ ok: false, reason: "expired" });
  });

  it("finds the protected file of an embedded game", () => {
    expect(embedEngineGame("/embed/ring-shift/game.js")).toBe("ring-shift");
    expect(embedEngineGame("/embed/ring-shift/index.html")).toBeNull();
    expect(embedEngineGame("/embed/ring-shift/boot.js")).toBeNull();
    expect(embedEngineGame("/embed/../game.js")).toBeNull();
    expect(embedGameId("/embed/ring-shift/index.html")).toBe("ring-shift");
  });
});

describe("Ring Shift's game.js through src/proxy.ts", () => {
  const get = (q = "", cookie?: string) =>
    proxy(new NextRequest(`http://localhost:3000/embed/ring-shift/game.js${q}`, { headers: cookie ? { cookie } : {} }));
  const passes = (r: Response) => r.headers.get("x-middleware-next") === "1";
  const fresh = () => `?grant=${encodeURIComponent(signGrant({ sessionId: "s", game: "ring-shift" }, SECRET))}`;

  it("game time off: served as today, grant or not", () => {
    vi.stubEnv("GAME_TIME", "");
    expect(passes(get())).toBe(true);
  });

  it("game time on: needs a valid grant for this game", () => {
    vi.stubEnv("GAME_TIME", "on");
    vi.stubEnv("GAME_GRANT_SECRET", SECRET);
    expect(get().status).toBe(403);
    expect(get("?grant=forged.value").status).toBe(403);
    const other = signGrant({ sessionId: "s", game: "tile-match" }, SECRET);
    expect(get(`?grant=${encodeURIComponent(other)}`).status).toBe(403);
    const old = signGrant({ sessionId: "s", game: "ring-shift" }, SECRET, new Date(Date.now() - 10 * 60_000));
    expect(get(`?grant=${encodeURIComponent(old)}`).status).toBe(403);
    expect(passes(get(fresh()))).toBe(true);
    expect(get().headers.get("cache-control")).toBe("no-store");
  });

  it("follows the content policy and fails closed", () => {
    vi.stubEnv("GAME_TIME", "on");
    vi.stubEnv("GAME_GRANT_SECRET", SECRET);
    vi.stubEnv("GAME_TIME_POLICY", "ring-shift:FREE");
    expect(passes(get())).toBe(true);
    vi.stubEnv("GAME_TIME_POLICY", "ring-shift:DISABLED");
    expect(get(fresh()).status).toBe(404);
    vi.stubEnv("GAME_TIME_POLICY", "");
    vi.stubEnv("GAME_TIME", "yes"); // not a valid value: unavailable, not free
    expect(get(fresh()).status).toBe(503);
    vi.stubEnv("GAME_TIME", "on");
    vi.stubEnv("NODE_ENV", "production"); // production without database and sign-in: unavailable
    expect(get(fresh()).status).toBe(503);
  });

  it("opt-in (tests): metered only with the opt-in cookie", () => {
    vi.stubEnv("GAME_TIME", "opt-in");
    vi.stubEnv("GAME_GRANT_SECRET", SECRET);
    expect(passes(get())).toBe(true);
    expect(get("", "rworld_game_time=1").status).toBe(403);
  });
});
