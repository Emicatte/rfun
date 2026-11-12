import { describe, expect, it } from "vitest";
import { local } from "@/server/rate-limit";

describe("local rate limit", () => {
  it("allows up to the limit per window, then resets", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(local("k", 3, 10, t).ok).toBe(true);
    expect(local("k", 3, 10, t).ok).toBe(false);
    expect(local("k", 3, 10, t + 10_001).ok).toBe(true);
  });
});
