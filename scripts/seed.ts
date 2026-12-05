// Catalog seed: inserts the initial categories and products if missing (never overwrites admin
// edits, never touches users, balances or the ledger). Run by hand, never by a deploy.
//
//   npm run db:seed                                          shows the target and stops
//   npm run db:seed -- --apply --confirm-host <hostname>     inserts the missing catalog rows
//
// Uses DATABASE_URL (the runtime role is enough). Test recharge packages are only added with
// RECHARGE_PROVIDER=sandbox, and never in production. Test game time is never seeded: credit test
// accounts with scripts/game-time-adjust.ts.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { seedCatalog } from "../src/server/catalog/seed";
import * as schema from "../src/server/db/schema";
import { gamesHostUrl } from "../src/server/launch";

const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const i = argv.indexOf("--confirm-host");
const confirmHost = i >= 0 ? argv[i + 1] : undefined;

if (process.env.VERCEL === "1") {
  console.error("Refusing to seed inside a Vercel build or function: run it by hand.");
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(2);
}
const host = new URL(url).hostname;
const sandbox = process.env.RECHARGE_PROVIDER === "sandbox" && process.env.NODE_ENV !== "production";
const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 10_000 });
try {
  const db = (await pool.query(`select current_database() as db, current_user as role`)).rows[0];
  // Frame games get their launch URL from GAMES_HOST_URL at seed time.
  const gamesHost = gamesHostUrl();
  console.log(JSON.stringify({ host, database: db.db, role: db.role, gamesHost, testRechargePackages: sandbox }));
  if (!apply) {
    console.log("Nothing changed. To insert the missing catalog rows: npm run db:seed -- --apply --confirm-host <host>");
    process.exit(0);
  }
  if (confirmHost !== host) {
    console.error(`--confirm-host must be exactly ${host} (the database you mean to change).`);
    process.exit(2);
  }
  if (!process.env.GAMES_HOST_URL && !["localhost", "127.0.0.1"].includes(host)) {
    console.error("GAMES_HOST_URL is not set: the games would point at http://localhost:3400. Set it to the games host of this environment.");
    process.exit(2);
  }
  await seedCatalog(drizzle(pool, { schema }), { includeTestPackages: sandbox });
  console.log("catalog seeded");
} finally {
  await pool.end();
}
