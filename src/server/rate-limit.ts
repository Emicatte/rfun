/**
 * Fixed-window rate limits. With UPSTASH_REDIS_REST_URL/TOKEN set, counters are shared across
 * instances (needed on serverless); otherwise they live in this process only, which is fine for
 * local development but not a real limit on Vercel. The deployment docs call this out.
 */

type Result = { ok: boolean; remaining: number; resetSeconds: number };

const memory = new Map<string, { count: number; reset: number }>();

/**
 * When the shared store fails, this instance stops asking it for a while: every request would
 * otherwise wait for the timeout (1.5 s) during an outage.
 */
const STORE_BACKOFF_MS = 30_000;
const store = { downUntil: 0, lastWarned: 0 };

/**
 * Counts one request against `key`. Rate limits only protect the service from floods: balances and
 * the ledger never depend on them (PostgreSQL, row locks), so a store outage weakens the limit to a
 * per-instance one and changes nothing in the accounts.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number, now = Date.now()): Promise<Result> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token && now >= store.downUntil) {
    try {
      return await upstash(url, token, key, limit, windowSeconds);
    } catch (err) {
      // Fail open on the shared store, but still apply the local limit.
      store.downUntil = now + STORE_BACKOFF_MS;
      if (now - store.lastWarned > 60_000) {
        store.lastWarned = now;
        console.error(JSON.stringify({ level: "error", msg: "rate_limit_store_unavailable", error: (err as Error).message.slice(0, 120), retryInSeconds: STORE_BACKOFF_MS / 1000 }));
      }
    }
  }
  return local(key, limit, windowSeconds, now);
}

/** Test helper. */
export function resetStoreState() {
  store.downUntil = 0;
  store.lastWarned = 0;
  memory.clear();
}

export function local(key: string, limit: number, windowSeconds: number, now = Date.now()): Result {
  const entry = memory.get(key);
  if (!entry || entry.reset <= now) {
    memory.set(key, { count: 1, reset: now + windowSeconds * 1000 });
    if (memory.size > 10_000) {
      for (const [k, v] of memory) if (v.reset <= now) memory.delete(k);
    }
    return { ok: true, remaining: limit - 1, resetSeconds: windowSeconds };
  }
  entry.count += 1;
  return { ok: entry.count <= limit, remaining: Math.max(0, limit - entry.count), resetSeconds: Math.ceil((entry.reset - now) / 1000) };
}

async function upstash(url: string, token: string, key: string, limit: number, windowSeconds: number): Promise<Result> {
  const k = `rworld:rl:${key}`;
  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify([["INCR", k], ["EXPIRE", k, String(windowSeconds), "NX"], ["TTL", k]]),
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) throw new Error(`upstash ${res.status}`);
  const [incr, , ttl] = (await res.json()) as { result: number }[];
  const count = incr?.result ?? 0;
  return { ok: count <= limit, remaining: Math.max(0, limit - count), resetSeconds: Math.max(1, ttl?.result ?? windowSeconds) };
}

export function tooMany(resetSeconds: number): Response {
  return new Response(JSON.stringify({ error: { code: "rate_limited", message: "Too many requests, try again shortly." } }), {
    status: 429,
    headers: { "content-type": "application/json", "retry-after": String(resetSeconds), "cache-control": "no-store" },
  });
}
