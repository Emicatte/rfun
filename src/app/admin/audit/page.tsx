import { desc } from "drizzle-orm";
import { getDb, schema } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const db = await getDb();
  const rows = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.at)).limit(100);
  return (
    <div>
      <h1 className="text-h2">Audit log</h1>
      <p className="mt-2 text-body-sm text-ink-2">Last 100 events: sign-ins, catalog changes, recharge state changes, account deletions.</p>
      <div className="card mt-6 overflow-x-auto px-5 py-2">
<table className="table-plain">
        <thead className="text-ink-2">
          <tr>
            <th>When (UTC)</th>
            <th>Action</th>
            <th>Actor</th>
            <th>Target</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="text-ink-2">{r.at.toISOString().slice(0, 19).replace("T", " ")}</td>
              <td >{r.action}</td>
              <td className="max-w-[12rem] truncate text-ink-2">{r.actor}</td>
              <td className="max-w-[16rem] truncate text-ink-2">{r.target ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
</div>
    </div>
  );
}
