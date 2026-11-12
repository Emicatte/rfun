"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "@/server/audit";
import { currentUser } from "@/server/auth/current";
import { cookieOptions, SESSION_COOKIE } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";

/**
 * Deletes the portal account: profile, sessions and links. Recharge records are kept for
 * accounting with the user reference removed (ON DELETE SET NULL), as payment law requires.
 */
export async function deleteAccount(formData: FormData) {
  const user = await currentUser();
  if (!user) redirect("/");
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") {
    redirect("/profile?delete=confirm");
  }
  const db = await getDb();
  await audit(db, { actor: user.id, action: "account.deleted" });
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", cookieOptions(0));
  redirect("/?deleted=1");
}
