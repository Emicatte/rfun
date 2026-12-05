import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { local, rateLimit, resetStoreState } from "@/server/rate-limit";

describe("local rate limit", () => {
  it("allows up to the limit per window, then resets", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(local("k", 3, 10, t).ok).toBe(true);
    expect(local("k", 3, 10, t).ok).toBe(false);
    expect(local("k", 3, 10, t + 10_001).ok).toBe(true);
  });
});

describe("shared rate limit (Upstash REST)", () => {
  /** A minimal Upstash REST stand-in: counts requests and commands, keeps counters in memory. */
  function fakeUpstash() {
    const counters = new Map<string, number>();
    const seen = { requests: 0, commands: 0 };
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      seen.requests++;
      const cmds = JSON.parse(String(init.body)) as string[][];
      seen.commands += cmds.length;
      const out = cmds.map(([cmd, key]) => {
        if (cmd === "INCR") counters.set(key!, (counters.get(key!) ?? 0) + 1);
        return { result: cmd === "INCR" ? counters.get(key!) : cmd === "TTL" ? 60 : 1 };
      });
      return new Response(JSON.stringify(out), { status: 200 });
    });
    return { fetch, seen };
  }

  beforeEach(() => {
    resetStoreState();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://upstash.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("costs one HTTP request and three commands per counted request, shared by every instance", async () => {
    const up = fakeUpstash();
    vi.stubGlobal("fetch", up.fetch);
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await rateLimit("gt:action:u1", 3, 60)).ok);
    expect(results).toEqual([true, true, true, false]);
    expect(up.seen).toEqual({ requests: 4, commands: 12 });
    // The counter lives in the store: another instance (fresh local memory) is refused too.
    resetStoreState();
    expect((await rateLimit("gt:action:u1", 3, 60)).ok).toBe(false);
  });

  it("an outage falls back to the local limit at once, warns once, and retries the store after 30 s", async () => {
    const down = vi.fn(async () => {
      throw new Error("fetch failed");
    });
    vi.stubGlobal("fetch", down);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = 5_000_000;
    expect((await rateLimit("login:1.2.3.4", 2, 60, t)).ok).toBe(true);
    expect((await rateLimit("login:1.2.3.4", 2, 60, t + 10)).ok).toBe(true);
    expect((await rateLimit("login:1.2.3.4", 2, 60, t + 20)).ok).toBe(false); // the local limit still applies
    expect(down).toHaveBeenCalledTimes(1); // no 1.5 s wait on every request during the outage
    expect(errors.mock.calls.filter((c) => String(c[0]).includes("rate_limit_store_unavailable"))).toHaveLength(1);
    const up = fakeUpstash();
    vi.stubGlobal("fetch", up.fetch);
    await rateLimit("login:1.2.3.4", 2, 60, t + 30_001);
    expect(up.seen.requests).toBe(1); // back on the shared store
    errors.mockRestore();
  });
});
