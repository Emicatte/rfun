// Support tool: corrects a user's game time with a compensating ADMIN_ADJUSTMENT entry (the ledger
// is never edited). Needs DATABASE_URL of the target database; prints the entry and the new balance.
//   npx tsx scripts/game-time-adjust.ts --user <user id or e-mail> --seconds <±n> --reason "<why>" [--key <idempotency key>]
// A repeated --key changes nothing (safe to re-run). Without --key a new one is made each run.
import { eq, or } from "drizzle-orm";
import { getDb, schema } from "../src/server/db";
import { getBalance, postEntry, reconcile } from "../src/server/game-time/ledger";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ""), process.argv[i + 1] ?? "");
const who = args.get("user");
const seconds = Number(args.get("seconds"));
const reason = args.get("reason")?.trim();
if (!who || !Number.isSafeInteger(seconds) || seconds === 0 || !reason) {
  console.error('usage: --user <id|email> --seconds <±n> --reason "<why>" [--key <idempotency key>]');
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set (refusing to adjust an in-memory database)");
  process.exit(2);
}

const db = await getDb();
const isId = /^[0-9a-f-]{36}$/.test(who);
const found = await db
  .select({ id: schema.users.id, email: schema.users.email, issuer: schema.users.issuer })
  .from(schema.users)
  .where(isId ? or(eq(schema.users.id, who), eq(schema.users.email, who)) : eq(schema.users.email, who))
  .limit(3);
const user = found[0];
if (!user) {
  console.error("no such user");
  process.exit(1);
}
// Accounts are identified by issuer + subject; an e-mail can belong to more than one of them.
if (found.length > 1) {
  console.error(`more than one account has this e-mail; use the user id instead:\n${found.map((u) => `  ${u.id}  ${u.issuer}`).join("\n")}`);
  process.exit(1);
}
const key = args.get("key") || `admin:${crypto.randomUUID()}`;
const result = await postEntry(db, {
  userId: user.id,
  type: "ADMIN_ADJUSTMENT",
  seconds,
  source: "admin:cli",
  idempotencyKey: key,
  metadata: { reason, operator: process.env.USER ?? "unknown" },
});
const b = await getBalance(db, user.id);
console.log(JSON.stringify({ user: user.id, result: result.status, key, availableSeconds: b.availableSeconds, books: (await reconcile(db, user.id)).ok }, null, 1));
process.exit(0);
