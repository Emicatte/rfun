// Inserts the initial categories and products if missing (never overwrites admin edits).
// Test recharge packages are only added with RECHARGE_PROVIDER=sandbox, and never in production.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { seedCatalog } from "../src/server/catalog/seed";
import * as schema from "../src/server/db/schema";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url, max: 1 });
const sandbox = process.env.RECHARGE_PROVIDER === "sandbox" && process.env.NODE_ENV !== "production";
await seedCatalog(drizzle(pool, { schema }), { includeTestPackages: sandbox });
await pool.end();
console.log("catalog seeded");
