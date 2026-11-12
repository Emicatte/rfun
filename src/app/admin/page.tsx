import { sql } from "drizzle-orm";
import { oidcSettings } from "@/server/auth/oidc";
import { getDb, schema } from "@/server/db";
import { trustedOrigins } from "@/server/launch";
import { getRechargeProvider } from "@/server/recharge/providers";

export const dynamic = "force-dynamic";

type Probe = { slug: string; name: string; url: string | null; status: "ok" | "error" | "skipped"; detail: string; ms?: number };

async function probe(slug: string, name: string, url: string | null): Promise<Probe> {
  if (!url) return { slug, name, url, status: "skipped", detail: "No health URL configured" };
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return { slug, name, url, status: "error", detail: "Invalid URL" };
  }
  // Only origins we already trust for launches: the admin panel must not become an SSRF tool.
  if (!trustedOrigins().has(target.origin)) return { slug, name, url, status: "skipped", detail: "Origin not in TRUSTED_LAUNCH_ORIGINS" };
  const t0 = performance.now();
  try {
    const res = await fetch(target, { signal: AbortSignal.timeout(4000), redirect: "manual", cache: "no-store" });
    const ms = Math.round(performance.now() - t0);
    return { slug, name, url, status: res.ok ? "ok" : "error", detail: `HTTP ${res.status}`, ms };
  } catch (e) {
    return { slug, name, url, status: "error", detail: e instanceof Error ? e.message.slice(0, 80) : "Unreachable" };
  }
}

export default async function AdminHome() {
  const db = await getDb();
  const products = await db.select({ slug: schema.products.slug, name: schema.products.name, healthUrl: schema.products.healthUrl }).from(schema.products);
  const probes = await Promise.all(products.map((p) => probe(p.slug, p.name, p.healthUrl)));
  const [counts] = await db.select({ products: sql<number>`count(*)::int`, live: sql<number>`count(*) filter (where status='active' and publication='published')::int` }).from(schema.products);
  let recharge = "Off (RECHARGE_PROVIDER not set)";
  try {
    const p = getRechargeProvider();
    if (p) recharge = p.isTest ? "Sandbox (test only)" : `External provider (${p.name})`;
  } catch (e) {
    recharge = `Misconfigured: ${e instanceof Error ? e.message : "error"}`;
  }
  const oidc = oidcSettings();
  const config: [string, string][] = [
    ["Database", process.env.DATABASE_URL ? "PostgreSQL (DATABASE_URL)" : "PGlite (local file or memory)"],
    ["Identity provider", oidc ? new URL(oidc.issuer).host : "Not configured"],
    ["Recharge", recharge],
    ["Rate limits", process.env.UPSTASH_REDIS_REST_URL ? "Shared (Upstash)" : "Per instance only"],
    ["Trusted launch origins", [...trustedOrigins()].join(", ")],
  ];
  return (
    <div className="grid gap-12">
      <section>
        <h1 className="text-3xl font-extrabold">Overview</h1>
        <p className="mt-2 text-mute">
          {counts?.products ?? 0} products, {counts?.live ?? 0} live.
        </p>
      </section>
      <section aria-labelledby="health">
        <h2 id="health" className="text-xl font-bold">
          Integration health
        </h2>
        <table className="mt-4 w-full text-left text-sm">
          <thead className="text-mute">
            <tr>
              <th className="py-2 pr-4 font-medium">Product</th>
              <th className="py-2 pr-4 font-medium">Endpoint</th>
              <th className="py-2 pr-4 font-medium">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10 border-y border-white/10">
            {probes.map((p) => (
              <tr key={p.slug}>
                <td className="py-3 pr-4 font-semibold">{p.name}</td>
                <td className="max-w-xs truncate py-3 pr-4 text-mute">{p.url ?? "—"}</td>
                <td className={`py-3 pr-4 ${p.status === "ok" ? "text-volt" : p.status === "error" ? "text-danger" : "text-mute"}`} data-testid={`health-${p.slug}`}>
                  {p.status === "ok" ? "Up" : p.status === "error" ? "Down" : "Not checked"} · {p.detail}
                  {p.ms !== undefined ? ` · ${p.ms} ms` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="meta mt-2">Checked live when this page loads, from the server, with a 4 s timeout.</p>
      </section>
      <section aria-labelledby="cfg">
        <h2 id="cfg" className="text-xl font-bold">
          Configuration
        </h2>
        <dl className="mt-4 divide-y divide-white/10 border-y border-white/10 text-sm">
          {config.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[12rem_minmax(0,1fr)] gap-3 py-3">
              <dt className="text-mute">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
