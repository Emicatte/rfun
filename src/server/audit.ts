import { type Db, schema } from "./db";

export async function audit(db: Db, entry: { actor: string; action: string; target?: string; data?: Record<string, unknown> }) {
  await db.insert(schema.auditLog).values({
    actor: entry.actor,
    action: entry.action,
    target: entry.target ?? null,
    data: entry.data ?? null,
  });
}
