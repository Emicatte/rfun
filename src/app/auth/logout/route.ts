import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { cookieOptions, revokeSession, SESSION_COOKIE } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { appOrigin, problem, sameOrigin } from "@/server/http";

export const dynamic = "force-dynamic";

/** POST only, same-origin only: a cross-site page cannot sign people out. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return problem(403, "bad_origin", "Cross-origin request refused");
  const jar = await cookies();
  await revokeSession(await getDb(), jar.get(SESSION_COOKIE)?.value);
  const res = NextResponse.redirect(new URL("/", appOrigin(req)), 303);
  res.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
  return res;
}
