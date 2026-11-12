import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return json({ status: "ok", database: "ok" });
  } catch {
    return json({ status: "degraded", database: "unreachable" }, { status: 503 });
  }
}
