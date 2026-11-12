import type { CreateSessionInput, CreateSessionOutput, RechargeProvider } from "./contract";

/**
 * RECHARGE_PROVIDER selects the adapter:
 *   unset    → recharges are off (the UI says so; nothing can be bought)
 *   sandbox  → local test provider, refused when NODE_ENV=production
 *   http     → the external service (RECHARGE_API_URL, RECHARGE_API_KEY, RECHARGE_REDIRECT_ORIGINS)
 */
export function getRechargeProvider(env: Record<string, string | undefined> = process.env): RechargeProvider | null {
  const kind = env.RECHARGE_PROVIDER;
  if (!kind) return null;
  if (!webhookSecret(env)) return null;
  if (kind === "sandbox") {
    if (env.NODE_ENV === "production") throw new Error("The sandbox recharge provider cannot run in production");
    return sandboxProvider;
  }
  if (kind === "http") return httpProvider(env);
  throw new Error(`Unknown RECHARGE_PROVIDER "${kind}"`);
}

export function webhookSecret(env: Record<string, string | undefined> = process.env): string | null {
  const s = env.RECHARGE_WEBHOOK_SECRET;
  return s && s.length >= 32 ? s : null;
}

/** Local only: "pays" on a page of this app that says it is a test, then sends a signed event. */
const sandboxProvider: RechargeProvider = {
  name: "sandbox",
  isTest: true,
  async createSession(input: CreateSessionInput): Promise<CreateSessionOutput> {
    const id = `sbx_${input.reference}`;
    return { providerSessionId: id, redirectUrl: `/dev/recharge-sandbox?reference=${encodeURIComponent(input.reference)}` };
  },
};

function httpProvider(env: Record<string, string | undefined>): RechargeProvider {
  const base = env.RECHARGE_API_URL;
  const key = env.RECHARGE_API_KEY;
  if (!base || !key) throw new Error("RECHARGE_API_URL and RECHARGE_API_KEY are required for RECHARGE_PROVIDER=http");
  const allowed = new Set(
    (env.RECHARGE_REDIRECT_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => new URL(s).origin),
  );
  return {
    name: "external",
    isTest: false,
    async createSession(input) {
      const res = await fetch(new URL("/v1/recharge-sessions", base), {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": input.reference },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Recharge provider responded ${res.status}`);
      const body = (await res.json()) as Partial<CreateSessionOutput>;
      if (!body.redirectUrl || !body.providerSessionId) throw new Error("Recharge provider response is missing fields");
      const target = new URL(body.redirectUrl);
      if (target.protocol !== "https:" || !allowed.has(target.origin)) {
        throw new Error("Recharge provider redirect is not in RECHARGE_REDIRECT_ORIGINS");
      }
      return { redirectUrl: target.toString(), providerSessionId: body.providerSessionId };
    },
  };
}

/**
 * For request paths: a misconfigured provider (e.g. the sandbox in production) switches
 * recharges off and logs, instead of breaking product pages. The admin overview shows the error.
 */
export function rechargeProviderOrNull(): RechargeProvider | null {
  try {
    return getRechargeProvider();
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "recharge_provider_misconfigured", error: err instanceof Error ? err.message : String(err) }));
    return null;
  }
}
