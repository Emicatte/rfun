import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { currentUser } from "@/server/auth/current";
import { getDb, schema } from "@/server/db";
import { appOrigin, problem, sameOrigin } from "@/server/http";
import { signPayload, SIGNATURE_HEADER } from "@/server/recharge/contract";
import { rechargeProviderOrNull, webhookSecret } from "@/server/recharge/providers";

export const dynamic = "force-dynamic";

/**
 * SANDBOX ONLY. Plays the external service: builds the event the provider would send, signs it
 * with the webhook secret and posts it to our real webhook endpoint over HTTP, so the whole
 * verification path runs. Unavailable unless RECHARGE_PROVIDER=sandbox outside production.
 */
export async function POST(req: Request) {
  const provider = rechargeProviderOrNull();
  const secret = webhookSecret();
  if (!provider?.isTest || !secret || process.env.NODE_ENV === "production") return problem(404, "not_found", "Not found");
  if (!sameOrigin(req)) return problem(403, "bad_origin", "Cross-origin request refused");
  const user = await currentUser();
  if (!user) return problem(401, "unauthenticated", "Sign in first");

  const form = await req.formData();
  const reference = String(form.get("reference") ?? "");
  const outcome = form.get("outcome") === "decline" ? "recharge.failed" : "recharge.succeeded";
  const db = await getDb();
  const [txn] = await db.select().from(schema.rechargeTransactions).where(eq(schema.rechargeTransactions.reference, reference)).limit(1);
  if (!txn || txn.userId !== user.id) return problem(404, "not_found", "Unknown reference");

  const event = {
    id: `evt_sbx_${randomUUID()}`,
    type: outcome,
    created: Math.floor(Date.now() / 1000),
    data: {
      reference: txn.reference,
      providerTransactionId: `sbx_txn_${randomUUID()}`,
      amountMinor: txn.amountMinor,
      currency: txn.currency,
      ...(outcome === "recharge.failed" ? { reason: "Declined in the sandbox" } : {}),
    },
  };
  const raw = JSON.stringify(event);
  const res = await fetch(`${appOrigin(req)}/api/recharge/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", [SIGNATURE_HEADER]: signPayload(secret, raw) },
    body: raw,
  });
  if (!res.ok) return problem(502, "webhook_failed", `Webhook answered ${res.status}`);
  return NextResponse.redirect(new URL(`/recharge/return?reference=${txn.reference}`, appOrigin(req)), 303);
}
