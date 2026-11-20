"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";

type Pkg = { id: string; label: string; price: { amountMinor: number; currency: string }; test?: boolean };


/** Starts a recharge with the external service. The price shown is the catalog's; the server re-reads it. */
export function RechargePanel({ productSlug, packages, signedIn, isTest }: { productSlug: string; packages: Pkg[]; signedIn: boolean; isTest: boolean }) {
  const { d, money } = useI18n();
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
      if (!res.ok) throw new Error(body?.error?.message ?? d.recharge.couldNotStart);
      window.location.assign(body.redirectUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : d.recharge.couldNotStart);
      setBusy(null);
    }
  }

  return (
    <div className="mt-6 max-w-2xl">
      {isTest && (
        <p className="notice notice-warning mb-4" role="note">
          {d.recharge.sandbox}
        </p>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
        {packages.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-4">
            <span>
              <span className="block font-semibold">{p.label}</span>
              <span className="text-body-sm tabular-nums text-ink-2">{money(p.price.amountMinor, p.price.currency)}</span>
            </span>
            {signedIn ? (
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => start(p.id)} data-testid={`recharge-${p.id}`}>
                {busy === p.id ? d.recharge.opening : d.recharge.recharge}
              </button>
            ) : (
              <a className="btn btn-secondary btn-sm" href={`/auth/login?returnTo=${encodeURIComponent(`/games/${productSlug}`)}`}>
                {d.recharge.signInToRecharge}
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
      <p className="mt-4 text-caption text-ink-2">{d.recharge.paymentNote}</p>
    </div>
  );
}
