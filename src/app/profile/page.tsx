import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { GameTimeHistory } from "@/components/GameTimeHistory";
import { Linked } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { currentUser } from "@/server/auth/current";
import { oidcSettings } from "@/server/auth/oidc";
import { getDb, schema } from "@/server/db";
import { gameTimeOn } from "@/server/game-time/request";
import { deleteAccount } from "./actions";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.account };
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ delete?: string }> }) {
  const [user, { d, t, n, date }] = await Promise.all([currentUser(), getI18n()]);
  const p = d.profile;
  if (!user && !oidcSettings()) {
    // This deployment has no sign-in: say what that means instead of offering a button that cannot work.
    return (
      <div className="page max-w-2xl pb-[var(--section-y)] pt-14">
        <h1 className="text-h1">{p.title}</h1>
        <p className="mt-3 text-body-lg text-ink-2">{t(d.support.accountsNone)}</p>
        <p className="mt-2 text-body-lg text-ink-2">{t(d.support.accounts2)}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/games" className="btn btn-primary">
            {d.common.browseGames}
          </Link>
          <Link href="/rfun" className="btn btn-secondary">
            {d.nav.studio}
          </Link>
        </div>
      </div>
    );
  }
  if (!user) {
    return (
      <div className="page max-w-2xl pb-[var(--section-y)] pt-14">
        <h1 className="text-h1">{p.title}</h1>
        <p className="mt-3 text-body-lg text-ink-2">{p.signedOutLead}</p>
        <a href="/auth/login?returnTo=/profile" className="btn btn-primary mt-8">
          {d.common.signIn}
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
      <p className="eyebrow">{p.title}</p>
      <h1 className="mt-3 text-h1">{user.displayName || user.email || p.player}</h1>

      <section className="card mt-10 p-6" aria-labelledby="acct">
        <h2 id="acct" className="text-h4">
          {p.profile}
        </h2>
        <dl className="mt-4 divide-y divide-line border-t border-line text-body-sm">
          <Row k={p.email} v={user.email ? `${user.email} ${user.emailVerified ? p.verified : p.notVerified}` : p.emailNotShared} />
          <Row k={p.memberSince} v={date(user.createdAt)} />
          <Row k={p.signedInWith} v={new URL(user.issuer).host} />
          {user.role === "admin" && <Row k={p.role} v={p.administrator} />}
        </dl>
        <form action="/auth/logout" method="post" className="mt-5">
          <button type="submit" className="btn btn-secondary btn-sm">
            {p.signOut}
          </button>
        </form>
      </section>

      <section className="card mt-6 p-6" aria-labelledby="linked">
        <h2 id="linked" className="text-h4">
          {p.products}
        </h2>
        <ul className="mt-4 divide-y divide-line border-t border-line text-body-sm">
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">Rfun Studio</span>
            <span className="text-ink-2">
              {linkedRfun ? t(p.linkedOn, { date: date(linkedRfun.linkedAt) }) : p.studioNotLinked}
            </span>
          </li>
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">SCRAPLINE</span>
            <span className="text-ink-2">{p.scraplineNote}</span>
          </li>
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">Ring Shift</span>
            <span className="text-ink-2">{p.ringShiftNote}</span>
          </li>
          <li className="grid gap-1 py-4 md:grid-cols-[10rem_minmax(0,1fr)]">
            <span className="font-semibold">{p.otherGames}</span>
            <span className="text-ink-2">{t(p.unityGamesNote)}</span>
          </li>
        </ul>
      </section>

      {(await gameTimeOn()) && <GameTimeHistory db={db} userId={user.id} />}

      <section className="card mt-6 p-6" aria-labelledby="rech">
        <h2 id="rech" className="text-h4">
          {p.recharges}
        </h2>
        {recharges.length === 0 ? (
          <p className="mt-4 text-body-sm text-ink-2">{p.noRecharges}</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line text-body-sm">
            {recharges.map((r) => (
              <li key={r.reference} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="font-semibold">{r.packageSnapshot.label}</span> <span className="text-ink-2">· {r.productSlug}</span>
                  <span className="block text-caption text-ink-2">
                    {date(r.createdAt)} · {t(p.ref, { ref: r.reference.slice(0, 8) })}
                  </span>
                </span>
                <span className={r.status === "succeeded" ? "text-success" : r.status === "pending" ? "text-warning" : "text-ink-2"}>{p.rechargeStatus[r.status as keyof typeof p.rechargeStatus] ?? r.status}</span>
              </li>
            ))}
          </ul>
        )}
        {ents.length > 0 && (
          <p className="text-body-sm text-ink-2 mt-3">
            {n(p.activeEntitlements, ents.filter((e) => e.status === "active").length)}{" "}
            {ents.some((e) => e.delivery === "pending") && p.pendingDelivery}
          </p>
        )}
      </section>

      <section className="card mt-6 border-danger/30 p-6" aria-labelledby="del">
        <h2 id="del" className="text-h4">
          {p.deleteTitle}
        </h2>
        <p className="mt-2 text-body-sm text-ink-2">{p.deleteBody}</p>
        <form action={deleteAccount} className="mt-4 flex flex-wrap items-center gap-3">
          <label className="w-full text-label text-ink" htmlFor="confirm">
            {p.deleteLabel}
          </label>
          <input id="confirm" name="confirm" className="field w-48" placeholder={p.deletePlaceholder} autoComplete="off" dir="ltr" />
          <button type="submit" className="btn btn-danger">
            {p.deleteButton}
          </button>
          {del === "confirm" && (
            <span className="text-body-sm text-danger" role="alert">
              {p.deleteConfirm}
            </span>
          )}
        </form>
      </section>
      <p className="text-body-sm text-ink-2 mt-10">
        <Linked template={p.dataQuestions} href="/legal/privacy" label={p.privacyNotice} />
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

