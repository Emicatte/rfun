// Showcase deployments only (RWORLD_DB=memory): builds the in-memory catalog database once, at
// build time, and saves it to var/showcase-db.tar.gz. Each production server instance then loads
// that file instead of running initdb, migrations and the seed on its first request (see
// SHOWCASE_SNAPSHOT in src/server/db/index.ts). With a real DATABASE_URL there is nothing to do.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { seedCatalog } from "../src/server/catalog/seed";
import * as schema from "../src/server/db/schema";

const out = path.join(process.cwd(), "var", "showcase-db.tar.gz");

if (process.env.DATABASE_URL || process.env.RWORLD_DB !== "memory") {
  console.log("Not a showcase build (RWORLD_DB is not memory): no database snapshot needed");
  process.exit(0);
}

const started = Date.now();
const pglite = new PGlite();
const db = drizzle(pglite, { schema });
await migrate(db, { migrationsFolder: "drizzle" });
// Same rule as the running app: sandbox packages only when the sandbox provider is on.
await seedCatalog(db as never, { includeTestPackages: process.env.RECHARGE_PROVIDER === "sandbox" });
const dump = await pglite.dumpDataDir("gzip");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(await dump.arrayBuffer()));
await pglite.close();
console.log(`Showcase database snapshot written to ${path.relative(process.cwd(), out)} in ${Date.now() - started} ms`);
process.exit(0);
