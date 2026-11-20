import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.privacy };
}

/** A factual inventory of what this portal stores, kept in step with src/server/db/schema.ts. */
export default async function PrivacyPage() {
  const { d, t } = await getI18n();
  const l = d.legal;
  return (
    <Prose kicker={l.kicker} title={l.privacyTitle}>
      <p className="rounded-xl border notice notice-warning">{t(l.privacyDraft)}</p>
      <h2>{l.whatWeStore}</h2>
      <ul>
        <li>{l.store1}</li>
        <li>{l.store2}</li>
        <li>{l.store3}</li>
        <li>{l.store4}</li>
      </ul>
      <h2>{l.whatWeDont}</h2>
      <ul>
        <li>{l.dont1}</li>
        <li>{l.dont2}</li>
        <li>{l.dont3}</li>
      </ul>
      <h2>{l.cookies}</h2>
      <ul>
        <li>{l.cookies1}</li>
        <li>{l.cookies2}</li>
        <li>{l.cookies3}</li>
      </ul>
      <h2>{l.otherGames}</h2>
      <p>{l.studioPanel}</p>
      <h2>{l.deleting}</h2>
      <p>{l.deletingBody}</p>
    </Prose>
  );
}
