// Database migrations, run deliberately by a person, never by a deploy (docs/GAME_TIME_CONFIG.md).
//
//   npm run db:migrate                                         status only: target, applied, pending
//   npm run db:migrate -- --apply --confirm-host <hostname>    apply the pending migrations
//
// Uses MIGRATION_DATABASE_URL: the owner role over a DIRECT connection (on Neon, the host without
// "-pooler"). DATABASE_URL, the portal's runtime credentials, is never used here. Inside a Vercel
// build this script does nothing, so no deployment can change a database. Pending migrations that
// drop, truncate, delete, rename or retype anything are refused unless --allow-destructive is given.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import pg from "pg";
import { planMigrations } from "../src/server/db/migrations";

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const apply = flag("apply");

if (process.env.VERCEL === "1") {
  if (apply) {
    console.error("Refusing to apply migrations inside a Vercel build or function: run them by hand.");
    process.exit(1);
  }
  console.log("Vercel build: migrations are never run during a deploy (see docs/GAME_TIME_CONFIG.md).");
  process.exit(0);
}

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error(
    process.env.DATABASE_URL
      ? "MIGRATION_DATABASE_URL is not set. DATABASE_URL holds the runtime credentials and is never used for migrations."
      : "MIGRATION_DATABASE_URL is not set.",
  );
  process.exit(2);
}
const target = new URL(url);
if (/-pooler\./.test(target.hostname)) {
  console.error(`${target.hostname} is a pooled host. Migrations need the direct connection (the same host without "-pooler").`);
  process.exit(2);
}

const files = readMigrationFiles({ migrationsFolder: "drizzle" });
const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 10_000 });
try {
  const exists = await pool.query(`select to_regclass('drizzle.__drizzle_migrations') is not null as ok`);
  const applied = exists.rows[0].ok
    ? (await pool.query(`select hash, created_at from drizzle.__drizzle_migrations order by created_at`)).rows.map((r) => ({ hash: r.hash as string, createdAt: Number(r.created_at) }))
    : [];
  const plan = planMigrations(files, applied);
  const who = await pool.query(`select current_user as role, current_database() as db, current_setting('server_version') as version`);
  console.log(
    JSON.stringify(
      {
        host: target.hostname,
        database: who.rows[0].db,
        role: who.rows[0].role,
        postgres: who.rows[0].version,
        applied: plan.applied.map((m) => m.tag),
        pending: plan.pending.map((m) => m.tag),
        changedSinceApplied: plan.changed.map((m) => m.tag),
        destructive: plan.destructive,
      },
      null,
      1,
    ),
  );
  if (plan.changed.length) {
    console.error("Applied migration files were edited afterwards; fix the files before going on.");
    process.exit(1);
  }
  if (!apply) {
    console.log(plan.pending.length ? "Status only. To apply: npm run db:migrate -- --apply --confirm-host <host>" : "Up to date.");
    process.exit(0);
  }
  if (value("confirm-host") !== target.hostname) {
    console.error(`--confirm-host must be exactly ${target.hostname} (the database you mean to change).`);
    process.exit(2);
  }
  if (plan.destructive.length && !flag("allow-destructive")) {
    console.error("Pending migrations contain destructive statements (listed above). Refusing without --allow-destructive.");
    process.exit(1);
  }
  if (!plan.pending.length) {
    console.log("Nothing to apply.");
    process.exit(0);
  }
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  console.log(`Applied: ${plan.pending.map((m) => m.tag).join(", ")}`);
} finally {
  await pool.end();
}
