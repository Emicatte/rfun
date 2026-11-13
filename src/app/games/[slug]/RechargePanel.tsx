"use client";

import { useState } from "react";

type Pkg = { id: string; label: string; price: { amountMinor: number; currency: string }; test?: boolean };

const money = (p: Pkg["price"]) => new Intl.NumberFormat("en-IE", { style: "currency", currency: p.currency }).format(p.amountMinor / 100);

/** Starts a recharge with the external service. The price shown is the catalog's; the server re-reads it. */
export function RechargePanel({ productSlug, packages, signedIn, isTest }: { productSlug: string; packages: Pkg[]; signedIn: boolean; isTest: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(packageId: string) {
    setBusy(packageId);
    setError(null);
    try {
      const res = await fetch("/api/recharge/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productSlug, packageId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message ?? "Could not start the recharge");
      window.location.assign(body.redirectUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the recharge");
      setBusy(null);
    }
  }

  return (
    <div className="mt-6 max-w-2xl">
      {isTest && (
        <p className="notice notice-warning mb-4" role="note">
          Sandbox: these are test packages. No payment is taken and nothing is delivered to the product.
        </p>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
        {packages.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-4">
            <span>
              <span className="block font-semibold">{p.label}</span>
              <span className="text-body-sm tabular-nums text-ink-2">{money(p.price)}</span>
            </span>
            {signedIn ? (
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => start(p.id)} data-testid={`recharge-${p.id}`}>
                {busy === p.id ? "Opening…" : "Recharge"}
              </button>
            ) : (
              <a className="btn btn-secondary btn-sm" href={`/auth/login?returnTo=${encodeURIComponent(`/games/${productSlug}`)}`}>
                Sign in to recharge
              </a>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p className="notice notice-danger mt-3" role="alert">
          {error}
        </p>
      )}
      <p className="mt-4 text-caption text-ink-2">Payment is handled by the recharge service; your recharge shows as confirmed only after it tells us so.</p>
    </div>
  );
}
