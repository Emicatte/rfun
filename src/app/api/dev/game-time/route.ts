import { currentUser } from "@/server/auth/current";
import { getDb } from "@/server/db";
import { appOrigin, json, problem, sameOrigin } from "@/server/http";
import { SIGNATURE_HEADER } from "@/server/recharge/contract";
import { getPartner, linkPartnerUser, MOCK_PARTNER_ID, mockPartnerEvent } from "@/server/game-time/partners";

export const dynamic = "force-dynamic";

/**
 * DEVELOPMENT ONLY (GAME_TIME_MOCK_PARTNER=1, never in production). Plays a partner: links the
 * signed-in user to a mock external account, signs a credit event and posts it to the real partner
 * endpoint over HTTP, so signature, idempotency, mapping and conversion all run.
 */
export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production" || !getPartner(MOCK_PARTNER_ID)) return problem(404, "not_found", "Not found");
  if (!sameOrigin(req)) return problem(403, "bad_origin", "Cross-origin request refused");
  const user = await currentUser();
  if (!user) return problem(401, "unauthenticated", "Sign in first");
  const body = (await req.json().catch(() => ({}))) as { amountMinor?: unknown };
  const amountMinor = typeof body.amountMinor === "string" ? body.amountMinor : "100";

  await linkPartnerUser(await getDb(), { partnerId: MOCK_PARTNER_ID, externalUserId: `dev-${user.id}`, userId: user.id, verifiedVia: "dev-mock" });
  const { raw, signature } = mockPartnerEvent({ externalUserId: `dev-${user.id}`, amountMinor });
  const res = await fetch(new URL(`/api/game-time/partners/${MOCK_PARTNER_ID}/events`, appOrigin(req)), {
    method: "POST",
    headers: { "content-type": "application/json", [SIGNATURE_HEADER]: signature },
    body: raw,
  });
  return json(await res.json(), { status: res.status });
}
