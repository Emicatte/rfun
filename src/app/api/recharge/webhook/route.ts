import { getDb } from "@/server/db";
import { clientIp, json, problem } from "@/server/http";
import { rateLimit, tooMany } from "@/server/rate-limit";
import { SIGNATURE_HEADER, verifySignature, webhookEventSchema } from "@/server/recharge/contract";
import { rechargeProviderOrNull, webhookSecret } from "@/server/recharge/providers";
import { processEvent } from "@/server/recharge/service";

export const dynamic = "force-dynamic";
const MAX_BODY = 64 * 1024;

/**
 * Signed events from the recharge service. Order of checks: size → signature (with timestamp
 * tolerance) → schema → idempotent processing. 2xx means "recorded, do not retry"; the provider
 * retries on 5xx only.
 */
export async function POST(req: Request) {
  const rl = await rateLimit(`webhook:${clientIp(req)}`, 600, 60);
  if (!rl.ok) return tooMany(rl.resetSeconds);

  const provider = rechargeProviderOrNull();
  const secret = webhookSecret();
  if (!provider || !secret) return problem(503, "recharge_disabled", "Recharges are not enabled");

  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > MAX_BODY) return problem(413, "too_large", "Payload too large");
  const raw = await req.text();
  if (raw.length > MAX_BODY) return problem(413, "too_large", "Payload too large");

  const sig = verifySignature(secret, raw, req.headers.get(SIGNATURE_HEADER));
  if (!sig.ok) return problem(401, "bad_signature", `Signature check failed: ${sig.reason}`);

  let event;
  try {
    event = webhookEventSchema.parse(JSON.parse(raw));
  } catch {
    // Signed but unreadable: tell the provider not to retry the same bytes.
    return problem(422, "bad_event", "Event does not match the contract");
  }

  const result = await processEvent(await getDb(), provider.name, event, raw);
  return json({ received: true, result });
}
