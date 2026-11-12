import { z } from "zod";
import { currentUser } from "@/server/auth/current";
import { getDb } from "@/server/db";
import { appOrigin, json, problem, sameOrigin } from "@/server/http";
import { rateLimit, tooMany } from "@/server/rate-limit";
import { rechargeProviderOrNull } from "@/server/recharge/providers";
import { RechargeError, startRecharge } from "@/server/recharge/service";

export const dynamic = "force-dynamic";

const body = z.object({ productSlug: z.string().min(1).max(80), packageId: z.string().min(1).max(80) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return problem(403, "bad_origin", "Cross-origin request refused");
  const user = await currentUser();
  if (!user) return problem(401, "unauthenticated", "Sign in to recharge");
  const rl = await rateLimit(`recharge:${user.id}`, 10, 300);
  if (!rl.ok) return tooMany(rl.resetSeconds);

  const provider = rechargeProviderOrNull();
  if (!provider) return problem(503, "recharge_disabled", "Recharges are not available yet");

  let input;
  try {
    input = body.parse(await req.json());
  } catch {
    return problem(400, "bad_request", "productSlug and packageId are required");
  }
  try {
    const out = await startRecharge(await getDb(), provider, { ...input, userId: user.id, origin: appOrigin(req) });
    return json(out, { status: 201 });
  } catch (err) {
    if (err instanceof RechargeError) {
      const status = err.code === "provider_error" ? 502 : 404;
      return problem(status, err.code, err.message);
    }
    throw err;
  }
}
