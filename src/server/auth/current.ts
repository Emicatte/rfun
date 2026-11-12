import "server-only";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getDb } from "../db";
import { resolveSession, SESSION_COOKIE, type User } from "./session";

/** The signed-in user for this request (memoised per render), or null. */
export const currentUser = cache(async (): Promise<User | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return resolveSession(await getDb(), token);
});

/** Admin-only pages and actions: non-admins get a 404, so the area is not advertised. */
export async function requireAdmin(): Promise<User> {
  const user = await currentUser();
  if (!user || user.role !== "admin") notFound();
  return user;
}
