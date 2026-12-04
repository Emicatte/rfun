import { inArray } from "drizzle-orm";
import { getI18n } from "@/i18n/server";
import { formatGameTime } from "@/lib/duration";
import { type Db, schema } from "@/server/db";
import { getState } from "@/server/game-time/sessions";
import { listLedger } from "@/server/game-time/ledger";

/** Balance and movements of one user's game time (profile). Read-only: nothing here changes it. */
export async function GameTimeHistory({ db, userId }: { db: Db; userId: string }) {
  const [{ d, date }, state, entries] = await Promise.all([getI18n(), getState(db, userId), listLedger(db, userId, 50)]);
  const g = d.gameTime;
  const slugs = [...new Set(entries.filter((e) => e.type === "GAME_TIME_CONSUMPTION" && e.externalRef).map((e) => e.externalRef!))];
  const names = new Map(
    slugs.length ? (await db.select({ slug: schema.products.slug, name: schema.products.name }).from(schema.products).where(inArray(schema.products.slug, slugs))).map((r) => [r.slug, r.name]) : [],
  );
  const consumed = entries.filter((e) => e.type === "GAME_TIME_CONSUMPTION").reduce((n, e) => n - e.amountSeconds, 0);
  const label: Record<string, string> = {
    PARTNER_CREDIT: g.movePartner,
    DIRECT_PURCHASE: g.movePurchase,
    PROMOTIONAL_CREDIT: g.movePromo,
    LOYALTY_REWARD: g.moveLoyalty,
    REFUND: g.moveRefund,
    REVERSAL: g.moveReversal,
    ADMIN_ADJUSTMENT: g.moveAdjust,
  };
  return (
    <section className="card mt-6 p-6" aria-labelledby="game-time-title" id="game-time" data-testid="game-time-history">
      <h2 id="game-time-title" className="text-h4">
        {g.history}
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-body-sm sm:max-w-md">
        <div>
          <dt className="text-ink-2">{g.balance}</dt>
          <dd className="text-h4 tabular-nums" data-testid="game-time-available">
            {formatGameTime(state.availableSeconds)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-2">{g.played}</dt>
          <dd className="text-h4 tabular-nums">{formatGameTime(consumed)}</dd>
        </div>
      </dl>
      {entries.length === 0 ? (
        <p className="mt-4 text-body-sm text-ink-2">{g.noHistory}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-t border-line text-body-sm">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                <span className="font-semibold">
                  {e.type === "GAME_TIME_CONSUMPTION" ? g.movePlayed.replace("{game}", names.get(e.externalRef ?? "") ?? e.externalRef ?? "") : label[e.type]}
                </span>
                <span className="block text-caption text-ink-2">{date(e.createdAt)}</span>
              </span>
              <span className={`tabular-nums ${e.amountSeconds > 0 ? "text-success" : "text-ink-2"}`} dir="ltr">
                {e.amountSeconds > 0 ? "+" : "−"}
                {formatGameTime(Math.abs(e.amountSeconds))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-caption text-ink-2">{g.noCashValue}</p>
    </section>
  );
}
