// Applies SQL migrations in ./drizzle to DATABASE_URL. Run on deploy, before the new build serves traffic.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url && process.env.RWORLD_ALLOW_PGLITE === "1") {
  // Showcase deployment without Postgres: each server instance builds its own in-memory catalog.
  console.log("DATABASE_URL not set and RWORLD_ALLOW_PGLITE=1: no migrations to apply (in-memory catalog)");
  process.exit(0);
}
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url, max: 1 });
await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
await pool.end();
console.log("migrations applied");
