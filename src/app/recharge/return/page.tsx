import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Prose } from "@/components/Prose";
import { getI18n } from "@/i18n/server";
import { currentUser } from "@/server/auth/current";
import { getDb } from "@/server/db";
import { getRechargeForUser } from "@/server/recharge/service";
import { AutoRefresh } from "./AutoRefresh";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.rechargeStatus };
}

/** The status shown here always comes from our database (i.e. from verified webhooks), never from the URL. */
export default async function RechargeReturn({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const { reference } = await searchParams;
  const user = await currentUser();
  if (!user || !reference || !/^[0-9a-f-]{36}$/.test(reference)) notFound();
  const txn = await getRechargeForUser(await getDb(), reference, user.id);
  if (!txn) notFound();
  const { d, t } = await getI18n();
  const r = d.rechargeReturn;
  const text: [string, string] = {
    pending: [r.pendingTitle, r.pendingBody],
    succeeded: [r.succeededTitle, r.succeededBody],
    failed: [r.failedTitle, txn.statusReason ?? r.failedBody],
    refunded: [r.refundedTitle, r.refundedBody],
    reversed: [r.reversedTitle, r.reversedBody],
  }[txn.status] as [string, string];
  return (
    <Prose kicker={`${txn.packageSnapshot.label} · ${txn.productSlug}`} title={text[0]}>
      <p data-testid="recharge-status" data-status={txn.status}>
        {text[1]}
      </p>
      {txn.packageSnapshot.test && <p className="text-warning">{r.sandbox}</p>}
      <p className="text-body-sm text-ink-2">{t(r.reference, { ref: txn.reference })}</p>
      {txn.status === "pending" && <AutoRefresh />}
      <div className="flex flex-wrap gap-3">
        <Link href={`/games/${txn.productSlug}`} className="btn btn-secondary">
          {r.backToTitle}
        </Link>
        <Link href="/profile" className="btn btn-text">
          {r.yourRecharges}
        </Link>
      </div>
    </Prose>
  );
}
