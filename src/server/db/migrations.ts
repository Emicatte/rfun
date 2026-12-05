import { readFileSync } from "node:fs";
import path from "node:path";
import type { MigrationMeta } from "drizzle-orm/migrator";

/**
 * What `npm run db:migrate` would do: which migrations are applied, which are pending (drizzle
 * applies every file newer than the last applied one), which applied files were edited afterwards,
 * and which pending statements could destroy or rewrite existing data.
 */
export type Planned = { tag: string; folderMillis: number; hash: string; sql: string[] };

const DESTRUCTIVE = /\b(drop\s+(table|column|schema|index|constraint|type|view|sequence|function|trigger)|truncate|delete\s+from|rename\s+(to|column)|alter\s+column\s+"?\w+"?\s+(set\s+data\s+)?type)\b/i;

export function destructiveStatements(statements: string[]): string[] {
  return statements.map((s) => s.trim()).filter((s) => DESTRUCTIVE.test(s));
}

export function journalTags(folder = "drizzle"): Map<number, string> {
  const journal = JSON.parse(readFileSync(path.join(folder, "meta", "_journal.json"), "utf8")) as { entries: { when: number; tag: string }[] };
  return new Map(journal.entries.map((e) => [e.when, e.tag]));
}

export function planMigrations(files: MigrationMeta[], applied: { hash: string; createdAt: number }[], tags = journalTags()) {
  const all: Planned[] = files.map((f) => ({ tag: tags.get(f.folderMillis) ?? String(f.folderMillis), folderMillis: f.folderMillis, hash: f.hash, sql: f.sql }));
  const last = applied.reduce((m, a) => Math.max(m, a.createdAt), -Infinity);
  const byTime = new Map(applied.map((a) => [a.createdAt, a.hash]));
  const done = all.filter((m) => m.folderMillis <= last);
  const pending = all.filter((m) => m.folderMillis > last);
  const changed = done.filter((m) => byTime.has(m.folderMillis) && byTime.get(m.folderMillis) !== m.hash);
  const destructive = pending.flatMap((m) => destructiveStatements(m.sql).map((s) => `${m.tag}: ${s.replace(/\s+/g, " ").slice(0, 160)}`));
  return { applied: done, pending, changed, destructive };
}
