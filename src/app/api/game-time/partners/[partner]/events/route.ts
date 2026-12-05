import { getDb } from "@/server/db";
import { clientIp, json, problem } from "@/server/http";
import { rateLimit, tooMany } from "@/server/rate-limit";
import { SIGNATURE_HEADER } from "@/server/recharge/contract";
import { isBusy, isUnavailable } from "@/server/game-time/ledger";
import { getPartner, partnerEventSchema, processPartnerEvent, verifyPartnerRequest } from "@/server/game-time/partners";

export const dynamic = "force-dynamic";
const MAX_BODY = 16 * 1024;

/**
 * Server-to-server credits from an enabled partner. Off unless GAME_TIME_PARTNER_CREDITS=1 and the
 * partner is configured (unknown and disabled partners get the same 404). Checks, in order:
 * size → HMAC signature with timestamp (replay window ±300 s) → schema → idempotent processing.
 */
export async function POST(req: Request, ctx: { params: Promise<{ partner: string }> }) {
  const { partner: id } = await ctx.params;
  const partner = getPartner(id);
  if (!partner) return problem(404, "not_found", "Not found");
  const rl = await rateLimit(`partner:${id}:${clientIp(req)}`, 600, 60);
  if (!rl.ok) return tooMany(rl.resetSeconds);

  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY) return problem(413, "too_large", "Payload too large");
  const raw = await req.text();
  if (raw.length > MAX_BODY) return problem(413, "too_large", "Payload too large");
  const sig = verifyPartnerRequest(partner, raw, req.headers.get(SIGNATURE_HEADER));
  if (!sig.ok) return problem(401, "bad_signature", `Signature check failed: ${sig.reason}`);

  let event;
  try {
    event = partnerEventSchema.parse(JSON.parse(raw));
  } catch {
    return problem(422, "bad_event", "Event does not match the contract");
  }
  try {
    const out = await processPartnerEvent(await getDb(), partner, event, raw);
    return json({ received: true, ...out });
  } catch (err) {
    // Busy or unreachable database: nothing was recorded; the partner retries (the event is idempotent).
    if (isBusy(err) || isUnavailable(err)) return json({ error: { code: "busy", message: "Retry later" } }, { status: 503, headers: { "Retry-After": "5" } });
    throw err;
  }
}
