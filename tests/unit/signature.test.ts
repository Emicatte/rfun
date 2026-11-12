import { describe, expect, it } from "vitest";
import { signPayload, verifySignature } from "@/server/recharge/contract";

const secret = "s".repeat(40);
const body = JSON.stringify({ hello: "world" });

describe("webhook signatures", () => {
  it("accepts a fresh, correct signature", () => {
    const now = 1_800_000_000;
    expect(verifySignature(secret, body, signPayload(secret, body, now), now)).toEqual({ ok: true, timestamp: now });
  });
  it("rejects a tampered body", () => {
    const now = 1_800_000_000;
    expect(verifySignature(secret, body + " ", signPayload(secret, body, now), now)).toEqual({ ok: false, reason: "mismatch" });
  });
  it("rejects the wrong secret", () => {
    const now = 1_800_000_000;
    expect(verifySignature(secret, body, signPayload("x".repeat(40), body, now), now).ok).toBe(false);
  });
  it("rejects replays outside the tolerance, in both directions", () => {
    const t = 1_800_000_000;
    expect(verifySignature(secret, body, signPayload(secret, body, t), t + 301)).toEqual({ ok: false, reason: "stale" });
    expect(verifySignature(secret, body, signPayload(secret, body, t), t - 301)).toEqual({ ok: false, reason: "stale" });
  });
  it("rejects missing and malformed headers", () => {
    expect(verifySignature(secret, body, null).ok).toBe(false);
    expect(verifySignature(secret, body, "garbage")).toEqual({ ok: false, reason: "malformed" });
    expect(verifySignature(secret, body, "t=abc,v1=00")).toEqual({ ok: false, reason: "malformed" });
  });
  it("accepts any of several v1 signatures (secret rotation)", () => {
    const now = 1_800_000_000;
    const good = signPayload(secret, body, now).split(",")[1];
    expect(verifySignature(secret, body, `t=${now},v1=${"0".repeat(64)},${good}`, now).ok).toBe(true);
  });
});
