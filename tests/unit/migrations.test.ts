import { readMigrationFiles } from "drizzle-orm/migrator";
import { describe, expect, it } from "vitest";
import { destructiveStatements, journalTags, planMigrations } from "@/server/db/migrations";

const files = readMigrationFiles({ migrationsFolder: "drizzle" });

describe("migrations are deliberate and additive", () => {
  it("no migration in the repository drops, truncates, deletes, renames or retypes anything", () => {
    for (const f of files) expect(destructiveStatements(f.sql), journalTags().get(f.folderMillis)).toEqual([]);
  });

  it("the plan lists what is applied and pending, as drizzle will apply it", () => {
    const applied = files.slice(0, 3).map((f) => ({ hash: f.hash, createdAt: f.folderMillis }));
    const plan = planMigrations(files, applied);
    expect(plan.applied.map((m) => m.tag)).toEqual(["0000_init", "0001_game_time", "0002_game_time_pause_carry"]);
    expect(plan.pending.map((m) => m.tag)).toEqual(["0003_game_time_account_carry"]);
    expect(plan.changed).toEqual([]);
    expect(plan.destructive).toEqual([]);
    expect(planMigrations(files, []).pending).toHaveLength(files.length);
  });

  it("flags an applied migration whose file was edited afterwards", () => {
    const applied = files.map((f, i) => ({ hash: i === 1 ? "edited" : f.hash, createdAt: f.folderMillis }));
    expect(planMigrations(files, applied).changed.map((m) => m.tag)).toEqual(["0001_game_time"]);
  });

  it("flags destructive statements in pending migrations", () => {
    const bad = { sql: ['ALTER TABLE "users" DROP COLUMN "email";', 'ALTER TABLE "x" ADD COLUMN "y" integer;', 'ALTER TABLE "a" ALTER COLUMN "b" SET DATA TYPE text;', "TRUNCATE game_time_ledger;", 'ALTER TABLE "a" RENAME COLUMN "b" TO "c";'], folderMillis: 9e12, hash: "h", bps: true };
    const plan = planMigrations([...files, bad], files.map((f) => ({ hash: f.hash, createdAt: f.folderMillis })));
    expect(plan.destructive).toHaveLength(4);
    expect(plan.destructive.join("\n")).not.toContain('ADD COLUMN "y"');
  });
});
