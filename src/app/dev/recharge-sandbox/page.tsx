import { notFound } from "next/navigation";
import { currentUser } from "@/server/auth/current";
import { getDb } from "@/server/db";
import { rechargeProviderOrNull } from "@/server/recharge/providers";
import { getRechargeForUser } from "@/server/recharge/service";

export const dynamic = "force-dynamic";

/** SANDBOX ONLY: stands in for the external payment page during local development. */
export default async function SandboxPay({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const provider = rechargeProviderOrNull();
  if (!provider?.isTest || process.env.NODE_ENV === "production") notFound();
  const user = await currentUser();
  const { reference } = await searchParams;
  if (!user || !reference || !/^[0-9a-f-]{36}$/.test(reference)) notFound();
  const txn = await getRechargeForUser(await getDb(), reference, user.id);
  if (!txn) notFound();
  const amount = new Intl.NumberFormat("en-IE", { style: "currency", currency: txn.currency }).format(txn.amountMinor / 100);
  return (
    <div className="shell max-w-xl pt-16">
      <div className="rounded-[var(--radius-tile)] border-2 border-dashed border-warn/60 p-8">
        <p className="font-[family-name:var(--font-display)] text-sm font-bold text-warn">SANDBOX · NO MONEY MOVES</p>
        <h1 className="mt-3 text-3xl font-extrabold">Test recharge</h1>
        <p className="mt-3 text-mute">
          This page stands in for the external recharge service. Choosing an outcome sends a signed webhook to this app, exactly as the real service will.
        </p>
        <dl className="mt-6 space-y-1 text-sm">
          <div>
            <dt className="inline text-mute">Package: </dt>
            <dd className="inline">{txn.packageSnapshot.label}</dd>
          </div>
          <div>
            <dt className="inline text-mute">Amount: </dt>
            <dd className="inline">{amount} (test)</dd>
          </div>
          <div>
            <dt className="inline text-mute">Reference: </dt>
            <dd className="inline">{txn.reference}</dd>
          </div>
        </dl>
        <form action="/api/dev/recharge-sandbox" method="post" className="mt-8 flex flex-wrap gap-3">
          <input type="hidden" name="reference" value={txn.reference} />
          <button type="submit" name="outcome" value="approve" className="btn btn-primary" data-testid="sandbox-approve">
            Simulate success
          </button>
          <button type="submit" name="outcome" value="decline" className="btn btn-ghost">
            Simulate decline
          </button>
        </form>
      </div>
    </div>
  );
}
