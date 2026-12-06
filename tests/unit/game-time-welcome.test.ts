import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db, schema } from "@/server/db";
import { welcomeSeconds } from "@/server/game-time/config";
import { getBalance, listLedger, postEntry, reconcile, WELCOME_SOURCE } from "@/server/game-time/ledger";
import { grantWelcome, welcomePending } from "@/server/game-time/welcome";

const env = { ...process.env };
let db: Db;
let alice: { id: string; emailVerified: boolean };

beforeEach(async () => {
  db = await createTestDb();
  const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "alice" }).returning();
  alice = { id: u!.id, emailVerified: true };
});
afterEach(() => {
  process.env = { ...env };
});

describe("welcome credit (GAME_TIME_WELCOME_SECONDS)", () => {
  it("reads only whole seconds from 1 to 3600; anything else is off", () => {
    expect(welcomeSeconds({})).toBe(0);
    expect(welcomeSeconds({ GAME_TIME_WELCOME_SECONDS: "600" })).toBe(600);
    for (const bad of ["0", "-600", "600.5", "10m", "3601", " ", "1e3"]) expect(welcomeSeconds({ GAME_TIME_WELCOME_SECONDS: bad })).toBe(0);
  });

  it("is off unless the variable is set", async () => {
    delete process.env.GAME_TIME_WELCOME_SECONDS;
    expect(await grantWelcome(db, alice)).toBe("off");
    expect(await welcomePending(db, alice.id)).toBe(false);
    expect((await getBalance(db, alice.id)).availableSeconds).toBe(0);
  });

  it("credits a verified account once, as a promotional credit, with promotions still off", async () => {
    process.env.GAME_TIME_WELCOME_SECONDS = "600";
    delete process.env.GAME_TIME_PROMOTIONS;
    expect(await welcomePending(db, alice.id)).toBe(true);
    expect(await grantWelcome(db, alice)).toBe("applied");
    expect(await grantWelcome(db, alice)).toBe("already");
    await Promise.all([grantWelcome(db, alice), grantWelcome(db, alice)]);
    const b = await getBalance(db, alice.id);
    expect(b.availableSeconds).toBe(600);
    const entries = await listLedger(db, alice.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ type: "PROMOTIONAL_CREDIT", amountSeconds: 600, source: WELCOME_SOURCE });
    expect(await welcomePending(db, alice.id)).toBe(false);
    expect((await reconcile(db, alice.id)).problems).toEqual([]);
  });

  it("waits for a verified e-mail, then credits at the next sign-in", async () => {
    process.env.GAME_TIME_WELCOME_SECONDS = "600";
    expect(await grantWelcome(db, { ...alice, emailVerified: false })).toBe("unverified");
    expect((await getBalance(db, alice.id)).availableSeconds).toBe(0);
    expect(await welcomePending(db, alice.id)).toBe(true);
    expect(await grantWelcome(db, alice)).toBe("applied");
  });

  it("removing the variable stops new credits and keeps the ones given", async () => {
    process.env.GAME_TIME_WELCOME_SECONDS = "600";
    await grantWelcome(db, alice);
    delete process.env.GAME_TIME_WELCOME_SECONDS;
    const [u] = await db.insert(schema.users).values({ issuer: "https://idp.test", subject: "bob" }).returning();
    expect(await grantWelcome(db, { id: u!.id, emailVerified: true })).toBe("off");
    expect((await getBalance(db, alice.id)).availableSeconds).toBe(600);
  });

  it("does not open promotions: other amounts, keys or sources stay refused", async () => {
    process.env.GAME_TIME_WELCOME_SECONDS = "600";
    const base = { userId: alice.id, type: "PROMOTIONAL_CREDIT" as const };
    await expect(postEntry(db, { ...base, seconds: 6000, source: WELCOME_SOURCE, idempotencyKey: `welcome:${alice.id}` })).rejects.toThrow("disabled");
    await expect(postEntry(db, { ...base, seconds: 600, source: WELCOME_SOURCE, idempotencyKey: "welcome:someone-else" })).rejects.toThrow("disabled");
    await expect(postEntry(db, { ...base, seconds: 600, source: "promo", idempotencyKey: `welcome:${alice.id}` })).rejects.toThrow("disabled");
  });
});
