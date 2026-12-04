import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { type Db, schema } from "../db";
import { sha256 } from "../http";
import { signPayload, verifySignature } from "../recharge/contract";
import { flag } from "./config";
import { type ConversionPolicy, convertToSeconds, DEFAULT_POLICY } from "./conversion";
import { applyEntry, dbNow } from "./ledger";

/**
 * Foundations for partner credits. No real partner is integrated: their API, authentication and
 * currency rules are not known yet and are not guessed here. What exists is the internal path a
 * future adapter will feed:
 *
 *   signed request → partner enabled? → HMAC + timestamp (±300 s) → schema → idempotency
 *   (partner, transaction, kind) → user mapping (linked_accounts "partner:<id>") → conversion
 *   policy → ledger (PARTNER_CREDIT / REVERSAL) → balance
 *
 * The amount always comes from the partner's signed event, never from a browser.
 */

export const partnerEventSchema = z.object({
  partnerId: z.string().regex(/^[a-z0-9-]{2,40}$/),
  /** credit = top-up to convert; reversal = undo the credit with the same externalTransactionId. */
  kind: z.enum(["credit", "reversal"]).default("credit"),
  externalTransactionId: z.string().min(1).max(200),
  externalUserId: z.string().min(1).max(200),
  amountMinor: z.string().regex(/^\d{1,18}$/),
  currency: z.string().regex(/^[A-Z]{3}$/),
  occurredAt: z.string().datetime({ offset: true }),
});
export type PartnerCreditEvent = z.infer<typeof partnerEventSchema>;

export type PartnerConfig = { id: string; secrets: string[]; policy: ConversionPolicy; test: boolean };

type Env = Record<string, string | undefined>;

/** Local/test partner. Its secret is public on purpose: it can never be used in production. */
export const MOCK_PARTNER_ID = "mock";
const MOCK_SECRET = "mock-partner-secret-for-development-only-0000";

/**
 * GAME_TIME_PARTNER_CREDITS=1 and GAME_TIME_PARTNERS=<id>,<id> with
 * GAME_TIME_PARTNER_<ID>_SECRET=<≥32 chars>[,<next secret during rotation>].
 */
export function getPartner(id: string, env: Env = process.env): PartnerConfig | null {
  if (id === MOCK_PARTNER_ID) {
    if (env.GAME_TIME_MOCK_PARTNER !== "1") return null;
    if (env.NODE_ENV === "production") {
      console.error(JSON.stringify({ level: "error", msg: "mock_partner_refused_in_production" }));
      return null;
    }
    return { id, secrets: [MOCK_SECRET], policy: DEFAULT_POLICY, test: true };
  }
  if (!flag("GAME_TIME_PARTNER_CREDITS", env)) return null;
  const enabled = (env.GAME_TIME_PARTNERS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!enabled.includes(id)) return null;
  const secrets = (env[`GAME_TIME_PARTNER_${id.toUpperCase().replace(/-/g, "_")}_SECRET`] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length >= 32);
  if (secrets.length === 0) return null;
  // The commercial basis (1 USD = 60 s) until a per-partner policy is agreed.
  return { id, secrets, policy: DEFAULT_POLICY, test: false };
}

export function verifyPartnerRequest(partner: PartnerConfig, rawBody: string, header: string | null, nowSeconds?: number) {
  let last: ReturnType<typeof verifySignature> = { ok: false, reason: "missing" };
  for (const secret of partner.secrets) {
    last = verifySignature(secret, rawBody, header, nowSeconds);
    if (last.ok) return last;
  }
  return last;
}

/** Links an external account to a portal user. Only call from a verified linking flow. */
export async function linkPartnerUser(db: Db, input: { partnerId: string; externalUserId: string; userId: string; verifiedVia: string }) {
  await db
    .insert(schema.linkedAccounts)
    .values({ userId: input.userId, productSlug: `partner:${input.partnerId}`, externalAccountId: input.externalUserId, verifiedVia: input.verifiedVia })
    .onConflictDoNothing();
}

export type PartnerResult = "credited" | "reversed" | "duplicate" | "unmapped" | "rejected" | "ignored" | "orphan_reversal";

/** Applies one verified partner event exactly once. */
export async function processPartnerEvent(db: Db, partner: PartnerConfig, event: PartnerCreditEvent, rawBody: string, now?: Date): Promise<{ result: PartnerResult; reason?: string; seconds?: number }> {
  if (event.partnerId !== partner.id) return { result: "rejected", reason: "partner_mismatch" };
  return db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const t = now ?? (await dbNow(tx));
    const E = schema.partnerCreditEvents;
    const key = and(eq(E.partnerId, partner.id), eq(E.externalTransactionId, event.externalTransactionId), eq(E.kind, event.kind));
    // Insert first: under concurrency the unique key makes every copy but one wait and find it.
    const inserted = await tx
      .insert(E)
      .values({
        partnerId: partner.id,
        externalTransactionId: event.externalTransactionId,
        kind: event.kind,
        externalUserId: event.externalUserId,
        amountMinor: Number(event.amountMinor),
        currency: event.currency,
        occurredAt: new Date(event.occurredAt),
        payloadSha256: sha256(rawBody),
        result: "processing",
        receivedAt: t,
      })
      .onConflictDoNothing({ target: [E.partnerId, E.externalTransactionId, E.kind] })
      .returning({ id: E.id });
    if (inserted.length === 0) {
      // A retried event is a duplicate, except one that could not be credited because the user
      // was not linked yet: that one is tried again.
      const [prior] = await tx.select().from(E).where(key).for("update");
      if (prior?.result !== "unmapped") return { result: "duplicate" as const };
    }
    const finish = async (result: PartnerResult, extra: { reason?: string; userId?: string; seconds?: number; ledgerEntryId?: string } = {}) => {
      await tx
        .update(E)
        .set({ result, reason: extra.reason ?? null, userId: extra.userId ?? null, seconds: extra.seconds ?? null, ledgerEntryId: extra.ledgerEntryId ?? null })
        .where(key);
      return { result, reason: extra.reason, seconds: extra.seconds };
    };

    const [link] = await tx
      .select()
      .from(schema.linkedAccounts)
      .where(and(eq(schema.linkedAccounts.productSlug, `partner:${partner.id}`), eq(schema.linkedAccounts.externalAccountId, event.externalUserId)))
      .limit(1);

    if (event.kind === "credit") {
      const [reversal] = await tx
        .select()
        .from(E)
        .where(and(eq(E.partnerId, partner.id), eq(E.externalTransactionId, event.externalTransactionId), eq(E.kind, "reversal")))
        .limit(1);
      if (reversal) return finish("ignored", { reason: "already_reversed" });
      if (!link) return finish("unmapped", { reason: "unknown_external_user" });
      const conv = convertToSeconds(event.amountMinor, event.currency, partner.policy);
      if (!conv.ok) return finish("rejected", { reason: conv.error, userId: link.userId });
      const r = await applyEntry(
        tx,
        {
          userId: link.userId,
          type: "PARTNER_CREDIT",
          seconds: conv.seconds,
          source: `partner:${partner.id}`,
          externalRef: event.externalTransactionId,
          idempotencyKey: `partner:${partner.id}:${event.externalTransactionId}`,
          metadata: { amountMinor: event.amountMinor, currency: conv.currency, droppedFraction: conv.remainder, test: partner.test },
        },
        t,
      );
      if (r.status !== "applied") return finish("ignored", { reason: r.status, userId: link.userId });
      return finish("credited", { userId: link.userId, seconds: conv.seconds, ledgerEntryId: r.entry.id });
    }

    // Reversal: undoes exactly what the credit gave, never more than is still available.
    const [credit] = await tx
      .select()
      .from(E)
      .where(and(eq(E.partnerId, partner.id), eq(E.externalTransactionId, event.externalTransactionId), eq(E.kind, "credit")))
      .limit(1);
    if (!credit) return finish("orphan_reversal", { reason: "credit_not_received" });
    if (credit.result !== "credited" || !credit.userId || !credit.seconds) return finish("ignored", { reason: `credit_${credit.result}` });
    if (String(credit.amountMinor) !== event.amountMinor || credit.currency !== event.currency) {
      return finish("rejected", { reason: "amount_mismatch", userId: credit.userId });
    }
    const r = await applyEntry(
      tx,
      {
        userId: credit.userId,
        type: "REVERSAL",
        seconds: credit.seconds,
        source: `partner:${partner.id}`,
        externalRef: event.externalTransactionId,
        idempotencyKey: `partner:${partner.id}:${event.externalTransactionId}:reversal`,
        metadata: { reverses: credit.ledgerEntryId, test: partner.test },
      },
      t,
    );
    if (r.status === "applied") return finish("reversed", { userId: credit.userId, seconds: -r.entry.amountSeconds, ledgerEntryId: r.entry.id, reason: r.shortfall ? `shortfall_${r.shortfall}` : undefined });
    return finish("reversed", { userId: credit.userId, seconds: 0, reason: r.status });
  });
}

/** Development/test adapter: a signed event exactly as a partner would send it. */
export function mockPartnerEvent(input: { externalUserId: string; amountMinor: string; currency?: string; externalTransactionId?: string; kind?: "credit" | "reversal"; occurredAt?: string }, nowSeconds?: number) {
  const event: PartnerCreditEvent = {
    partnerId: MOCK_PARTNER_ID,
    kind: input.kind ?? "credit",
    externalTransactionId: input.externalTransactionId ?? `mock-${crypto.randomUUID()}`,
    externalUserId: input.externalUserId,
    amountMinor: input.amountMinor,
    currency: input.currency ?? "USD",
    occurredAt: input.occurredAt ?? new Date().toISOString(),
  };
  const raw = JSON.stringify(event);
  return { event, raw, signature: signPayload(MOCK_SECRET, raw, nowSeconds) };
}
