import { existsSync, mkdirSync, readFileSync } from "node:fs";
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
 * Showcase deployments (RWORLD_DB=memory, no Postgres) start every server instance with its own
 * in-memory database. Creating it from nothing (initdb, migrations, seed) took about 6 s on a cold
 * Vercel function, and the first visitor waited for all of it. `npm run db:snapshot` does that work
 * once at build time and saves the result here; a production instance loads it in well under a
 * second. Development and tests never use it, so a snapshot left over from older migrations cannot
 * leak into them.
 */
export const SHOWCASE_SNAPSHOT = path.join(process.cwd(), "var", "showcase-db.tar.gz");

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
    // Serverless-friendly: few connections per instance (use the provider's pooled URL), fail fast
    // when the database is unreachable, and never let one statement or idle transaction hold a
    // connection (and its locks) for long.
    holder.pool = new pg.Pool({
      connectionString: url,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      statement_timeout: 15_000,
      idle_in_transaction_session_timeout: 15_000,
    });
    // An idle connection the server closes (restart, failover, admin) emits "error" on the pool;
    // without a listener Node treats it as an uncaught exception. The pool replaces the connection.
    holder.pool.on("error", (err) => console.error(JSON.stringify({ level: "error", msg: "database_idle_connection_lost", error: err.message })));
    return drizzlePg(holder.pool, { schema });
  }
  if (process.env.NODE_ENV === "production" && process.env.RWORLD_ALLOW_PGLITE !== "1") {
    throw new Error("DATABASE_URL is required in production");
  }
  const memory = process.env.RWORLD_DB === "memory";
  if (memory && process.env.NODE_ENV === "production" && existsSync(SHOWCASE_SNAPSHOT)) {
    const pglite = new PGlite({ loadDataDir: new Blob([readFileSync(SHOWCASE_SNAPSHOT)]) });
    holder.pglite = pglite;
    const db = drizzlePglite(pglite, { schema }) as unknown as Db;
    // Built from these same migrations moments before; this only confirms it (one query).
    await migratePglite(db as never, { migrationsFolder: MIGRATIONS });
    return db;
  }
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
