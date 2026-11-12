import { and, asc, gte, lt } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { json, problem, safeEqual } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * Service-to-service: the payments team pulls our view of transactions for a period and
 * compares it with theirs. Bearer token in RECHARGE_RECON_TOKEN (32+ chars), max 31 days.
 */
export async function GET(req: Request) {
  const token = process.env.RECHARGE_RECON_TOKEN;
  if (!token || token.length < 32) return problem(503, "disabled", "Reconciliation is not configured");
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !safeEqual(auth.slice(7), token)) return problem(401, "unauthorized", "Bad token");

  const url = new URL(req.url);
  const from = new Date(url.searchParams.get("from") ?? "");
  const to = new Date(url.searchParams.get("to") ?? "");
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 31 * 86_400_000) {
    return problem(400, "bad_range", "from and to must be ISO dates, at most 31 days apart");
  }
  const db = await getDb();
  const rows = await db
    .select({
      reference: schema.rechargeTransactions.reference,
      provider: schema.rechargeTransactions.provider,
      providerTransactionId: schema.rechargeTransactions.providerTransactionId,
      productSlug: schema.rechargeTransactions.productSlug,
      packageId: schema.rechargeTransactions.packageId,
      amountMinor: schema.rechargeTransactions.amountMinor,
      currency: schema.rechargeTransactions.currency,
      status: schema.rechargeTransactions.status,
      createdAt: schema.rechargeTransactions.createdAt,
      updatedAt: schema.rechargeTransactions.updatedAt,
    })
    .from(schema.rechargeTransactions)
    .where(and(gte(schema.rechargeTransactions.createdAt, from), lt(schema.rechargeTransactions.createdAt, to)))
    .orderBy(asc(schema.rechargeTransactions.createdAt));
  return json({ from: from.toISOString(), to: to.toISOString(), count: rows.length, transactions: rows });
}
