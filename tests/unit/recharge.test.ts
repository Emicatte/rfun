import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db, schema } from "@/server/db";
import type { RechargeProvider, WebhookEvent } from "@/server/recharge/contract";
import { processEvent, RechargeError, startRecharge } from "@/server/recharge/service";

const sandbox: RechargeProvider = {
  name: "sandbox",
  isTest: true,
  createSession: async (i) => ({ providerSessionId: `sbx_${i.reference}`, redirectUrl: "/dev/recharge-sandbox" }),
};
const real: RechargeProvider = { ...sandbox, name: "external", isTest: false };

let db: Db;
let userId: string;

beforeEach(async () => {
  db = await createTestDb({ seed: true });
  const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "u1", email: "u1@test" }).returning();
  userId = u!.id;
});

function event(reference: string, type: WebhookEvent["type"], over: Partial<WebhookEvent["data"]> = {}, id = `evt_${Math.random()}`): WebhookEvent {
  return { id, type, created: 1, data: { reference, providerTransactionId: `ptx_${reference.slice(0, 8)}`, amountMinor: 799, currency: "EUR", ...over } };
}

async function start() {
  return startRecharge(db, sandbox, { userId, productSlug: "rfun", packageId: "test-credits-500", origin: "http://localhost:3000" });
}

describe("recharge lifecycle", () => {
  it("starts pending with the catalog price, not a client price", async () => {
    const { reference } = await start();
    const [txn] = await db.select().from(schema.rechargeTransactions).where(eq(schema.rechargeTransactions.reference, reference));
    expect(txn).toMatchObject({ status: "pending", amountMinor: 799, currency: "EUR", provider: "sandbox" });
    const ents = await db.select().from(schema.entitlements);
    expect(ents).toHaveLength(0);
  });

  it("refuses test packages with a non-test provider and unknown packages", async () => {
    await expect(startRecharge(db, real, { userId, productSlug: "rfun", packageId: "test-credits-500", origin: "x" })).rejects.toBeInstanceOf(RechargeError);
    await expect(startRecharge(db, sandbox, { userId, productSlug: "rfun", packageId: "nope", origin: "x" })).rejects.toBeInstanceOf(RechargeError);
  });

  it("grants exactly once, even when the same event is delivered twice", async () => {
    const { reference } = await start();
    const e = event(reference, "recharge.succeeded", {}, "evt_same");
    expect(await processEvent(db, "sandbox", e, JSON.stringify(e))).toBe("applied");
    expect(await processEvent(db, "sandbox", e, JSON.stringify(e))).toBe("duplicate");
    const ents = await db.select().from(schema.entitlements);
    expect(ents).toHaveLength(1);
    expect(ents[0]).toMatchObject({ kind: "credits", quantity: 500, status: "active", delivery: "pending" });
  });

  it("ignores a second success with a different event id", async () => {
    const { reference } = await start();
    await processEvent(db, "sandbox", event(reference, "recharge.succeeded"), "{}");
    expect(await processEvent(db, "sandbox", event(reference, "recharge.succeeded"), "{}")).toBe("ignored_transition");
    expect(await db.select().from(schema.entitlements)).toHaveLength(1);
  });

  it("refuses amount or currency mismatches and grants nothing", async () => {
    const { reference } = await start();
    expect(await processEvent(db, "sandbox", event(reference, "recharge.succeeded", { amountMinor: 1 }), "{}")).toBe("amount_mismatch");
    expect(await processEvent(db, "sandbox", event(reference, "recharge.succeeded", { currency: "USD" }), "{}")).toBe("amount_mismatch");
    expect(await db.select().from(schema.entitlements)).toHaveLength(0);
  });

  it("revokes the entitlement on refund and on reversal", async () => {
    const a = await start();
    await processEvent(db, "sandbox", event(a.reference, "recharge.succeeded"), "{}");
    expect(await processEvent(db, "sandbox", event(a.reference, "recharge.refunded"), "{}")).toBe("applied");
    const b = await start();
    await processEvent(db, "sandbox", event(b.reference, "recharge.succeeded"), "{}");
    expect(await processEvent(db, "sandbox", event(b.reference, "recharge.reversed"), "{}")).toBe("applied");
    const ents = await db.select().from(schema.entitlements);
    expect(ents.map((e) => e.status)).toEqual(["revoked", "revoked"]);
  });

  it("cannot refund a pending or failed recharge, nor fail a succeeded one", async () => {
    const { reference } = await start();
    expect(await processEvent(db, "sandbox", event(reference, "recharge.refunded"), "{}")).toBe("ignored_transition");
    await processEvent(db, "sandbox", event(reference, "recharge.failed"), "{}");
    expect(await processEvent(db, "sandbox", event(reference, "recharge.succeeded"), "{}")).toBe("ignored_transition");
    expect(await db.select().from(schema.entitlements)).toHaveLength(0);
  });

  it("does not accept another provider's events for a transaction", async () => {
    const { reference } = await start();
    expect(await processEvent(db, "external", event(reference, "recharge.succeeded"), "{}")).toBe("unknown_reference");
  });

  it("grants a time pass with an expiry and no delivery for games", async () => {
    const { reference } = await startRecharge(db, sandbox, { userId, productSlug: "scrapline", packageId: "test-pass-7d", origin: "x" });
    await processEvent(db, "sandbox", event(reference, "recharge.succeeded", { amountMinor: 299 }), "{}");
    const [ent] = await db.select().from(schema.entitlements);
    expect(ent).toMatchObject({ kind: "time_pass", quantity: null, delivery: "not_required" });
    expect(ent!.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 6.9 * 86_400_000);
  });
});
