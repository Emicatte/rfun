import { describe, expect, it } from "vitest";
import { checkLaunch, gamesHostUrl, safeReturnTo, trustedFrameOrigins, trustedOrigins } from "@/server/launch";

const origins = new Set(["https://2dgame-8ds5.vercel.app", "https://rframe.vercel.app"]);
const prod = { origins, production: true };

describe("checkLaunch", () => {
  it("allows trusted https origins", () => {
    expect(checkLaunch({ launchUrl: "https://rframe.vercel.app/", launchMode: "redirect" }, prod)).toEqual({
      ok: true,
      mode: "redirect",
      url: "https://rframe.vercel.app/",
    });
  });
  it.each([
    "https://evil.example/",
    "https://rframe.vercel.app.evil.example/",
    "http://rframe.vercel.app/",
    "javascript:alert(1)",
    "//rframe.vercel.app/",
    "/relative",
    "https://user:pass@rframe.vercel.app/",
    "data:text/html,hi",
  ])("refuses %s", (launchUrl) => {
    expect(checkLaunch({ launchUrl, launchMode: "redirect" }, prod).ok).toBe(false);
  });
  it("allows http localhost only outside production", () => {
    const local = new Set(["http://localhost:5173"]);
    expect(checkLaunch({ launchUrl: "http://localhost:5173/", launchMode: "redirect" }, { origins: local, production: false }).ok).toBe(true);
    expect(checkLaunch({ launchUrl: "http://localhost:5173/", launchMode: "redirect" }, { origins: local, production: true }).ok).toBe(false);
  });
  it("embed mode only accepts same-site /embed/ paths", () => {
    expect(checkLaunch({ launchUrl: "/embed/ring-shift/index.html", launchMode: "embed" }, prod).ok).toBe(true);
    // The player page lives at /arcade/<slug>; a game folder there would shadow it.
    expect(checkLaunch({ launchUrl: "/arcade/ring-shift/index.html", launchMode: "embed" }, prod).ok).toBe(false);
    for (const bad of ["https://evil.example/embed/x/", "/embed/../admin", "//evil.example/embed/a/b", "/admin", "/embed/x//y"]) {
      expect(checkLaunch({ launchUrl: bad, launchMode: "embed" }, prod).ok).toBe(false);
    }
  });
  describe("frame mode (games host)", () => {
    const frameOrigins = new Set(["https://games.example"]);
    const opts = { ...prod, frameOrigins, appOrigin: "https://portal.example" };
    it("accepts an https URL on a trusted frame origin", () => {
      expect(checkLaunch({ launchUrl: "https://games.example/player.html?game=pizza-panic", launchMode: "frame" }, opts)).toEqual({
        ok: true,
        mode: "frame",
        url: "https://games.example/player.html?game=pizza-panic",
      });
    });
    it.each([
      "https://evil.example/player.html",
      "http://games.example/player.html",
      "https://user:pw@games.example/player.html",
      "/embed/ring-shift/index.html",
      "javascript:alert(1)",
      // A redirect origin is not automatically a frame origin.
      "https://rframe.vercel.app/",
    ])("refuses %s", (launchUrl) => {
      expect(checkLaunch({ launchUrl, launchMode: "frame" }, opts).ok).toBe(false);
    });
    it("never frames the portal's own origin, even if it is listed", () => {
      const self = { ...opts, frameOrigins: new Set(["https://portal.example"]) };
      const r = checkLaunch({ launchUrl: "https://portal.example/player.html", launchMode: "frame" }, self);
      expect(r).toEqual({ ok: false, reason: "Framed games must be served from a separate origin" });
    });
    it("frame origins do not widen redirect origins", () => {
      expect(checkLaunch({ launchUrl: "https://games.example/", launchMode: "redirect" }, opts).ok).toBe(false);
    });
    it("allows the local games host over http only outside production", () => {
      const local = { frameOrigins: new Set(["http://localhost:3400"]), appOrigin: "http://localhost:3000" };
      const url = "http://localhost:3400/player.html?game=dominobreak";
      expect(checkLaunch({ launchUrl: url, launchMode: "frame" }, { ...local, production: false }).ok).toBe(true);
      expect(checkLaunch({ launchUrl: url, launchMode: "frame" }, { ...local, production: true }).ok).toBe(false);
    });
    it("defaults frame origins to GAMES_HOST_URL", () => {
      expect(gamesHostUrl({})).toBe("http://localhost:3400");
      expect(gamesHostUrl({ GAMES_HOST_URL: "https://games.example/" })).toBe("https://games.example");
      expect([...trustedFrameOrigins({ GAMES_HOST_URL: "https://games.example/" })]).toEqual(["https://games.example"]);
      expect([...trustedFrameOrigins({ TRUSTED_FRAME_ORIGINS: "https://a.example, https://b.example/x" })]).toEqual([
        "https://a.example",
        "https://b.example",
      ]);
    });
  });
  it("reads TRUSTED_LAUNCH_ORIGINS and normalises entries", () => {
    expect([...trustedOrigins({ TRUSTED_LAUNCH_ORIGINS: "https://a.example/path, nonsense ,https://b.example" })]).toEqual([
      "https://a.example",
      "https://b.example",
    ]);
  });
});

describe("safeReturnTo", () => {
  it.each([
    ["/profile", "/profile"],
    ["/games?category=arcade#top", "/games?category=arcade#top"],
    ["https://evil.example/", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["javascript:alert(1)", "/"],
    [null, "/"],
    ["/a\nb", "/"],
  ])("%s → %s", (input, out) => {
    expect(safeReturnTo(input)).toBe(out);
  });
});
