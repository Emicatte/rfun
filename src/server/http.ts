import { createHash, timingSafeEqual } from "node:crypto";

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Public origin of the portal (APP_ORIGIN in production, the request origin otherwise). */
export function appOrigin(req?: Request): string {
  const env = process.env.APP_ORIGIN;
  if (env) return new URL(env).origin;
  if (req) return new URL(req.url).origin;
  return "http://localhost:3000";
}

/**
 * CSRF defence for cookie-authenticated, state-changing route handlers: the browser must send
 * an Origin that is exactly ours. (Server Actions get the equivalent check from Next.js.)
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  return origin === appOrigin(req);
}

export function clientIp(req: Request): string {
  // Vercel sets x-forwarded-for with the client first; behind other proxies set TRUST_PROXY=0.
  if (process.env.TRUST_PROXY === "0") return "unknown";
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function problem(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return json({ error: { code, message, ...extra } }, { status });
}
