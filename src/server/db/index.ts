import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import pg from "pg";
import * as schema from "./schema";
import { seedCatalog } from "../catalog/seed";

export type Db = NodePgDatabase<typeof schema>;
export { schema };

type Holder = { db?: Promise<Db>; pglite?: PGlite; pool?: pg.Pool };
const g = globalThis as unknown as { __rworldDb?: Holder };
const holder: Holder = (g.__rworldDb ??= {});

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/**
 * Production: PostgreSQL from DATABASE_URL (Neon or any Postgres 15+); migrations run with
 * `npm run db:migrate` during deploy, never at request time.
 *
 * Local development and tests without DATABASE_URL: PGlite (real Postgres compiled to WASM)
 * in `var/pglite`, or in memory when RWORLD_DB=memory. Migrations and the catalog seed are
 * applied automatically, so `npm run dev` needs no Docker.
 */
export function getDb(): Promise<Db> {
  holder.db ??= open().catch((err) => {
    holder.db = undefined; // do not cache a failed connection
    throw err;
  });
  return holder.db;
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    holder.pool = new pg.Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 5) });
    return drizzlePg(holder.pool, { schema });
  }
  if (process.env.NODE_ENV === "production" && process.env.RWORLD_ALLOW_PGLITE !== "1") {
    throw new Error("DATABASE_URL is required in production");
  }
  const memory = process.env.RWORLD_DB === "memory";
  const dir = path.join(process.cwd(), "var", "pglite");
  if (!memory) mkdirSync(dir, { recursive: true });
  const pglite = new PGlite(memory ? undefined : dir);
  holder.pglite = pglite;
  const db = drizzlePglite(pglite, { schema }) as unknown as Db;
  await migratePglite(db as never, { migrationsFolder: MIGRATIONS });
  await seedCatalog(db, { includeTestPackages: process.env.RECHARGE_PROVIDER === "sandbox" });
  return db;
}

/** Test helper: a fresh in-memory database with migrations applied (no seed unless asked). */
export async function createTestDb(opts: { seed?: boolean } = {}): Promise<Db> {
  const pglite = new PGlite();
  const db = drizzlePglite(pglite, { schema }) as unknown as Db;
  await migratePglite(db as never, { migrationsFolder: MIGRATIONS });
  if (opts.seed) await seedCatalog(db, { includeTestPackages: true });
  return db;
}
