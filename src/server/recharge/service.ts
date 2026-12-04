import { and, eq } from "drizzle-orm";
import { audit } from "../audit";
import { type Db, schema } from "../db";
import { sha256 } from "../http";
import { applyEntry } from "../game-time/ledger";
import type { EventType, RechargeProvider, WebhookEvent } from "./contract";

type Txn = typeof schema.rechargeTransactions.$inferSelect;
type Status = Txn["status"];

export class RechargeError extends Error {
  constructor(
    public code: "not_found" | "no_package" | "provider_error" | "unavailable",
    message: string,
  ) {
    super(message);
  }
}

/** Allowed status changes. Anything else is recorded and ignored (never applied twice). */
const TRANSITIONS: Record<EventType, { from: Status[]; to: Status }> = {
  "recharge.succeeded": { from: ["pending"], to: "succeeded" },
  "recharge.failed": { from: ["pending"], to: "failed" },
  "recharge.refunded": { from: ["succeeded"], to: "refunded" },
  "recharge.reversed": { from: ["succeeded"], to: "reversed" },
};

/** Products that keep their own balances: the entitlement must still be delivered to them. */
const DELIVERY_REQUIRED = new Set(["rfun"]);

export async function startRecharge(
  db: Db,
  provider: RechargeProvider,
  input: { userId: string; productSlug: string; packageId: string; origin: string },
): Promise<{ reference: string; redirectUrl: string }> {
  const [product] = await db.select().from(schema.products).where(eq(schema.products.slug, input.productSlug)).limit(1);
  if (!product || product.publication !== "published" || product.status !== "active") {
    throw new RechargeError("not_found", "Product not available");
  }
  const pkg = product.rechargePackages.find((p) => p.id === input.packageId);
  if (!pkg) throw new RechargeError("no_package", "Unknown package");
  if (pkg.test && !provider.isTest) throw new RechargeError("no_package", "Test packages need the sandbox provider");

  // The price comes from the catalog snapshot, never from the request.
  const [txn] = await db
    .insert(schema.rechargeTransactions)
    .values({
      userId: input.userId,
      productSlug: product.slug,
      packageId: pkg.id,
      packageSnapshot: pkg,
      provider: provider.name,
      amountMinor: pkg.price.amountMinor,
      currency: pkg.price.currency,
    })
    .returning();
  const reference = txn!.reference;

  try {
    const session = await provider.createSession({
      reference,
      customerRef: input.userId,
      productSlug: product.slug,
      packageId: pkg.id,
      description: `${product.name} · ${pkg.label}`,
      amountMinor: pkg.price.amountMinor,
      currency: pkg.price.currency,
      returnUrl: `${input.origin}/recharge/return?reference=${reference}`,
      cancelUrl: `${input.origin}/games/${product.slug}`,
    });
    await db
      .update(schema.rechargeTransactions)
      .set({ providerSessionId: session.providerSessionId, updatedAt: new Date() })
      .where(eq(schema.rechargeTransactions.reference, reference));
    await audit(db, { actor: input.userId, action: "recharge.started", target: reference, data: { product: product.slug, package: pkg.id } });
    return { reference, redirectUrl: session.redirectUrl };
  } catch (err) {
    await db
      .update(schema.rechargeTransactions)
      .set({ status: "failed", statusReason: "provider_session_error", updatedAt: new Date() })
      .where(eq(schema.rechargeTransactions.reference, reference));
    throw new RechargeError("provider_error", err instanceof Error ? err.message : "Provider error");
  }
}

export type ProcessResult = "applied" | "duplicate" | "ignored_transition" | "unknown_reference" | "amount_mismatch";

/**
 * Applies one verified event, exactly once. The unique (provider, event_id) row is written in
 * the same database transaction as the status change and the entitlement, so a retried or
 * duplicated delivery can never grant twice, and a crash mid-way leaves nothing half-applied.
 */
export async function processEvent(db: Db, providerName: string, event: WebhookEvent, rawBody: string): Promise<ProcessResult> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(schema.webhookEvents)
      .values({
        provider: providerName,
        eventId: event.id,
        type: event.type,
        reference: event.data.reference,
        payloadSha256: sha256(rawBody),
        result: "processing",
      })
      .onConflictDoNothing({ target: [schema.webhookEvents.provider, schema.webhookEvents.eventId] })
      .returning({ id: schema.webhookEvents.id });
    if (inserted.length === 0) return "duplicate";
    const eventRowId = inserted[0]!.id;
    const finish = async (result: ProcessResult) => {
      await tx.update(schema.webhookEvents).set({ result }).where(eq(schema.webhookEvents.id, eventRowId));
      return result;
    };

    const [txn] = await tx
      .select()
      .from(schema.rechargeTransactions)
      .where(and(eq(schema.rechargeTransactions.reference, event.data.reference), eq(schema.rechargeTransactions.provider, providerName)))
      .for("update")
      .limit(1);
    if (!txn) return finish("unknown_reference");
    if (txn.amountMinor !== event.data.amountMinor || txn.currency !== event.data.currency) {
      await audit(tx as unknown as Db, {
        actor: `provider:${providerName}`,
        action: "recharge.amount_mismatch",
        target: txn.reference,
        data: { expected: [txn.amountMinor, txn.currency], got: [event.data.amountMinor, event.data.currency] },
      });
      return finish("amount_mismatch");
    }

    const rule = TRANSITIONS[event.type];
    if (!rule.from.includes(txn.status)) return finish("ignored_transition");

    await tx
      .update(schema.rechargeTransactions)
      .set({
        status: rule.to,
        statusReason: event.data.reason ?? null,
        // The charge id is kept: refund and reversal events may carry their own ids.
        providerTransactionId: txn.providerTransactionId ?? event.data.providerTransactionId,
        updatedAt: new Date(),
      })
      .where(eq(schema.rechargeTransactions.reference, txn.reference));

    const e = txn.packageSnapshot.entitlement;
    if (rule.to === "succeeded") {
      await tx.insert(schema.entitlements).values({
        userId: txn.userId,
        productSlug: txn.productSlug,
        kind: e.kind,
        quantity: e.kind === "credits" ? e.amount : e.kind === "game_time" ? e.seconds : null,
        expiresAt: e.kind === "time_pass" ? new Date(Date.now() + e.days * 86_400_000) : null,
        sourceReference: txn.reference,
        delivery: DELIVERY_REQUIRED.has(txn.productSlug) && e.kind !== "game_time" ? "pending" : "not_required",
      });
    } else if (rule.to === "refunded" || rule.to === "reversed") {
      await tx
        .update(schema.entitlements)
        .set({ status: "revoked", updatedAt: new Date() })
        .where(eq(schema.entitlements.sourceReference, txn.reference));
    }
    // Game time bought directly goes into the same ledger as every other source, only after this
    // verified event; a refund or reversal takes it back (never below zero).
    if (e.kind === "game_time" && txn.userId && (rule.to === "succeeded" || rule.to === "refunded" || rule.to === "reversed")) {
      await applyEntry(
        tx as unknown as Db,
        {
          userId: txn.userId,
          type: rule.to === "succeeded" ? "DIRECT_PURCHASE" : rule.to === "refunded" ? "REFUND" : "REVERSAL",
          seconds: e.seconds,
          source: `recharge:${providerName}`,
          externalRef: txn.reference,
          idempotencyKey: `recharge:${txn.reference}:${rule.to}`,
          metadata: { package: txn.packageId, amountMinor: txn.amountMinor, currency: txn.currency },
        },
        new Date(),
      );
    }

    await audit(tx as unknown as Db, {
      actor: `provider:${providerName}`,
      action: `recharge.${rule.to}`,
      target: txn.reference,
      data: { event: event.id },
    });
    return finish("applied");
  });
}

/** Read model for the return page and the profile: status always comes from the database. */
export async function getRechargeForUser(db: Db, reference: string, userId: string) {
  const [row] = await db
    .select()
    .from(schema.rechargeTransactions)
    .where(and(eq(schema.rechargeTransactions.reference, reference), eq(schema.rechargeTransactions.userId, userId)))
    .limit(1);
  return row ?? null;
}
