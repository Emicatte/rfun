import { createHmac } from "node:crypto";
import { z } from "zod";
import { safeEqual } from "../http";

/**
 * Integration contract with the external recharge service (run by a separate team).
 * The external service is authoritative for money: the portal never marks a recharge as
 * successful from anything the browser sends, only from a signed, verified webhook event.
 * Full description: docs/RECHARGE_CONTRACT.md. This is a proposal until the payments team
 * confirms it; field names may change, the guarantees below may not.
 */

export const EVENT_TYPES = ["recharge.succeeded", "recharge.failed", "recharge.refunded", "recharge.reversed"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const webhookEventSchema = z.object({
  id: z.string().min(8).max(200),
  type: z.enum(EVENT_TYPES),
  created: z.number().int().positive(),
  data: z.object({
    reference: z.string().uuid(),
    providerTransactionId: z.string().min(1).max(200),
    amountMinor: z.number().int().nonnegative(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    reason: z.string().max(500).optional(),
  }),
});
export type WebhookEvent = z.infer<typeof webhookEventSchema>;

export type CreateSessionInput = {
  reference: string;
  /** Opaque portal user id; no e-mail or name is shared unless the provider requires it. */
  customerRef: string;
  productSlug: string;
  packageId: string;
  description: string;
  amountMinor: number;
  currency: string;
  returnUrl: string;
  cancelUrl: string;
};
export type CreateSessionOutput = { redirectUrl: string; providerSessionId: string };

export interface RechargeProvider {
  readonly name: string;
  /** True only for the local sandbox: the UI labels everything as a test. */
  readonly isTest: boolean;
  createSession(input: CreateSessionInput): Promise<CreateSessionOutput>;
}

/* --------------------------------------------------------------- signatures */

export const SIGNATURE_HEADER = "rw-signature";
export const SIGNATURE_TOLERANCE_SECONDS = 300;

/** `t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>` */
export function signPayload(secret: string, rawBody: string, t = Math.floor(Date.now() / 1000)): string {
  const v1 = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

export type SignatureCheck = { ok: true; timestamp: number } | { ok: false; reason: "missing" | "malformed" | "mismatch" | "stale" };

export function verifySignature(
  secret: string,
  rawBody: string,
  header: string | null,
  now = Math.floor(Date.now() / 1000),
  tolerance = SIGNATURE_TOLERANCE_SECONDS,
): SignatureCheck {
  if (!header) return { ok: false, reason: "missing" };
  const parts = new Map<string, string[]>();
  for (const piece of header.split(",")) {
    const i = piece.indexOf("=");
    if (i <= 0) return { ok: false, reason: "malformed" };
    const k = piece.slice(0, i).trim();
    parts.set(k, [...(parts.get(k) ?? []), piece.slice(i + 1).trim()]);
  }
  const t = Number(parts.get("t")?.[0]);
  const sigs = parts.get("v1") ?? [];
  if (!Number.isInteger(t) || sigs.length === 0) return { ok: false, reason: "malformed" };
  // Replay protection: old (or far-future) timestamps are refused even with a valid signature.
  if (Math.abs(now - t) > tolerance) return { ok: false, reason: "stale" };
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  // Several v1 values are accepted so the provider can rotate secrets without downtime.
  return sigs.some((s) => safeEqual(s, expected)) ? { ok: true, timestamp: t } : { ok: false, reason: "mismatch" };
}
