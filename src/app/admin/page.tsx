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
        <h1 className="text-h2">Overview</h1>
        <p className="mt-2 text-ink-2">
          {counts?.products ?? 0} products, {counts?.live ?? 0} live.
        </p>
      </section>
      <section aria-labelledby="health">
        <h2 id="health" className="text-h3">
          Integration health
        </h2>
        <div className="card mt-4 overflow-x-auto px-5 py-2">
<table className="table-plain">
          <thead className="text-ink-2">
            <tr>
              <th>Product</th>
              <th>Endpoint</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {probes.map((p) => (
              <tr key={p.slug}>
                <td className="font-semibold">{p.name}</td>
                <td className="max-w-xs truncate text-ink-2">{p.url ?? "—"}</td>
                <td className={`py-3 pr-4 ${p.status === "ok" ? "text-success" : p.status === "error" ? "text-danger" : "text-ink-2"}`} data-testid={`health-${p.slug}`}>
                  {p.status === "ok" ? "Up" : p.status === "error" ? "Down" : "Not checked"} · {p.detail}
                  {p.ms !== undefined ? ` · ${p.ms} ms` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
</div>
        <p className="text-body-sm text-ink-2 mt-2">Checked live when this page loads, from the server, with a 4 s timeout.</p>
      </section>
      <section aria-labelledby="cfg">
        <h2 id="cfg" className="text-h3">
          Configuration
        </h2>
        <dl className="card mt-4 divide-y divide-line px-5 text-body-sm">
          {config.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[12rem_minmax(0,1fr)] gap-3 py-3">
              <dt className="text-ink-2">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
