import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Prose } from "@/components/Prose";
import { currentUser } from "@/server/auth/current";
import { getDb } from "@/server/db";
import { getRechargeForUser } from "@/server/recharge/service";
import { AutoRefresh } from "./AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Recharge status" };

/** The status shown here always comes from our database (i.e. from verified webhooks), never from the URL. */
export default async function RechargeReturn({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const { reference } = await searchParams;
  const user = await currentUser();
  if (!user || !reference || !/^[0-9a-f-]{36}$/.test(reference)) notFound();
  const txn = await getRechargeForUser(await getDb(), reference, user.id);
  if (!txn) notFound();
  const text: [string, string] = {
    pending: ["Waiting for confirmation", "We have not heard back from the recharge service yet. This page refreshes on its own."],
    succeeded: ["Recharge confirmed", "The recharge service confirmed the payment."],
    failed: ["Recharge not completed", txn.statusReason ?? "The payment did not go through."],
    refunded: ["Refunded", "This recharge was refunded."],
    reversed: ["Reversed", "This recharge was reversed by the payment provider."],
  }[txn.status] as [string, string];
  return (
    <Prose kicker={`${txn.packageSnapshot.label} · ${txn.productSlug}`} title={text[0]}>
      <p data-testid="recharge-status" data-status={txn.status}>
        {text[1]}
      </p>
      {txn.packageSnapshot.test && <p className="text-warning">Sandbox test: no money moved and nothing was delivered to the product.</p>}
      <p className="text-body-sm text-ink-2">Reference {txn.reference}</p>
      {txn.status === "pending" && <AutoRefresh />}
      <div className="flex flex-wrap gap-3">
        <Link href={`/games/${txn.productSlug}`} className="btn btn-secondary">
          Back to the title
        </Link>
        <Link href="/profile" className="btn btn-text">
          Your recharges
        </Link>
      </div>
    </Prose>
  );
}
