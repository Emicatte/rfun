import { desc } from "drizzle-orm";
import { getDb, schema } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const db = await getDb();
  const rows = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.at)).limit(100);
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Audit log</h1>
      <p className="mt-2 text-sm text-mute">Last 100 events: sign-ins, catalog changes, recharge state changes, account deletions.</p>
      <table className="mt-6 w-full text-left text-sm">
        <thead className="text-mute">
          <tr>
            <th className="py-2 pr-4 font-medium">When (UTC)</th>
            <th className="py-2 pr-4 font-medium">Action</th>
            <th className="py-2 pr-4 font-medium">Actor</th>
            <th className="py-2 font-medium">Target</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10 border-y border-white/10">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="py-2 pr-4 text-mute">{r.at.toISOString().slice(0, 19).replace("T", " ")}</td>
              <td className="py-2 pr-4 font-medium">{r.action}</td>
              <td className="max-w-[12rem] truncate py-2 pr-4 text-mute">{r.actor}</td>
              <td className="max-w-[16rem] truncate py-2 text-mute">{r.target ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
