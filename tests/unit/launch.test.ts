import { describe, expect, it } from "vitest";
import { checkLaunch, safeReturnTo, trustedOrigins } from "@/server/launch";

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
  it("embed mode only accepts same-site /arcade/ paths", () => {
    expect(checkLaunch({ launchUrl: "/arcade/ring-shift/index.html", launchMode: "embed" }, prod).ok).toBe(true);
    for (const bad of ["https://evil.example/arcade/x/", "/arcade/../admin", "//evil.example/arcade/a/b", "/admin", "/arcade/x//y"]) {
      expect(checkLaunch({ launchUrl: bad, launchMode: "embed" }, prod).ok).toBe(false);
    }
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
