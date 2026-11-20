import { BRAND } from "@/lib/brand";
import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { formatDate } from "@/components/product-view";
import { currentUser } from "@/server/auth/current";
import { getDb, schema } from "@/server/db";
import { deleteAccount } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account" };

const STATUS_TEXT: Record<string, string> = {
  pending: "Waiting for confirmation",
  succeeded: "Confirmed",
  failed: "Failed",
  refunded: "Refunded",
  reversed: "Reversed",
};

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ delete?: string }> }) {
  const user = await currentUser();
  if (!user) {
    return (
      <div className="page max-w-2xl pb-[var(--section-y)] pt-14">
        <h1 className="text-h1">Your account</h1>
        <p className="mt-3 text-body-lg text-ink-2">Sign in to see your profile, your linked products and your recharges.</p>
        <a href="/auth/login?returnTo=/profile" className="btn btn-primary mt-8">
          Sign in
        </a>
      </div>
    );
  }
  const db = await getDb();
  const [links, recharges, ents] = await Promise.all([
    db.select().from(schema.linkedAccounts).where(eq(schema.linkedAccounts.userId, user.id)),
    db.select().from(schema.rechargeTransactions).where(eq(schema.rechargeTransactions.userId, user.id)).orderBy(desc(schema.rechargeTransactions.createdAt)).limit(20),
    db.select().from(schema.entitlements).where(eq(schema.entitlements.userId, user.id)).orderBy(desc(schema.entitlements.createdAt)).limit(20),
  ]);
  const { delete: del } = await searchParams;
  const linkedRfun = links.find((l) => l.productSlug === "rfun");

  return (
    <div className="page max-w-4xl pb-[var(--section-y)] pt-10 md:pt-14">
      <p className="eyebrow">Your account</p>
      <h1 className="mt-3 text-h1">{user.displayName || user.email || "Player"}</h1>

      <section className="card mt-10 p-6" aria-labelledby="acct">
        <h2 id="acct" className="text-h4">
          Profile
        </h2>
        <dl className="mt-4 divide-y divide-line border-t border-line text-body-sm">
          <Row k="E-mail" v={user.email ? `${user.email}${user.emailVerified ? " (verified)" : " (not verified)"}` : "Not shared by your sign-in provider"} />
          <Row k="Member since" v={formatDate(user.createdAt)} />
          <Row k="Signed in with" v={new URL(user.issuer).host} />
          {user.role === "admin" && <Row k="Role" v="Administrator" />}
        </dl>
        <form action="/auth/logout" method="post" className="mt-5">
          <button type="submit" className="btn btn-secondary btn-sm">
            Sign out
          </button>
        </form>
      </section>

      <section className="card mt-6 p-6" aria-labelledby="linked">
        <h2 id="linked" className="text-h4">
          Products
        </h2>
        <ul className="mt-4 divide-y divide-line border-t border-line text-body-sm">
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">Rfun Studio</span>
            <span className="text-ink-2">
              {linkedRfun
                ? `Linked on ${formatDate(linkedRfun.linkedAt)}.`
                : "Not linked. Rfun Studio keeps its own account for now; linking will be offered from inside Rfun Studio once it supports this sign-in, and only after you confirm with your Rfun Studio password."}
            </span>
          </li>
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">SCRAPLINE</span>
            <span className="text-ink-2">Nothing to link: SCRAPLINE uses a callsign stored on the device you play on.</span>
          </li>
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">Ring Shift</span>
            <span className="text-ink-2">No account needed. Your best score is kept in this browser.</span>
          </li>
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">Pizza Panic, DominoBreak</span>
            <span className="text-ink-2">No account needed. The games keep their own progress in this browser, separate from your {BRAND.name} account.</span>
          </li>
        </ul>
      </section>

      <section className="card mt-6 p-6" aria-labelledby="rech">
        <h2 id="rech" className="text-h4">
          Recharges
        </h2>
        {recharges.length === 0 ? (
          <p className="mt-4 text-body-sm text-ink-2">No recharges yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line text-body-sm">
            {recharges.map((r) => (
              <li key={r.reference} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="font-semibold">{r.packageSnapshot.label}</span> <span className="text-ink-2">· {r.productSlug}</span>
                  <span className="block text-caption text-ink-2">
                    {formatDate(r.createdAt)} · ref {r.reference.slice(0, 8)}
                  </span>
                </span>
                <span className={r.status === "succeeded" ? "text-success" : r.status === "pending" ? "text-warning" : "text-ink-2"}>{STATUS_TEXT[r.status]}</span>
              </li>
            ))}
          </ul>
        )}
        {ents.length > 0 && (
          <p className="text-body-sm text-ink-2 mt-3">
            {ents.filter((e) => e.status === "active").length} active entitlement(s).{" "}
            {ents.some((e) => e.delivery === "pending") && "Some are waiting to be delivered to their product."}
          </p>
        )}
      </section>

      <section className="card mt-6 border-danger/30 p-6" aria-labelledby="del">
        <h2 id="del" className="text-h4">
          Delete your account
        </h2>
        <p className="mt-2 text-body-sm text-ink-2">
          This removes your profile, sessions and product links here. Recharge records are kept for accounting without your name or e-mail. It does not delete
          accounts you hold inside Rfun Studio or other products.
        </p>
        <form action={deleteAccount} className="mt-4 flex flex-wrap items-center gap-3">
          <label className="w-full text-label text-ink" htmlFor="confirm">
            Type DELETE to confirm
          </label>
          <input id="confirm" name="confirm" className="field w-48" placeholder="Type DELETE" autoComplete="off" />
          <button type="submit" className="btn btn-danger">
            Delete account
          </button>
          {del === "confirm" && (
            <span className="text-body-sm text-danger" role="alert">
              Type DELETE to confirm.
            </span>
          )}
        </form>
      </section>
      <p className="text-body-sm text-ink-2 mt-10">
        Questions about your data? Read the <Link href="/legal/privacy" className="link">privacy notice</Link>.
      </p>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-3">
      <dt className="text-ink-2">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
