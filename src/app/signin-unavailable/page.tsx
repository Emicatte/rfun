import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/Prose";
import { getI18n } from "@/i18n/server";
import { oidcSettings } from "@/server/auth/oidc";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).d.meta.signin };
}

const REASONS = ["expired", "denied", "provider", "config"] as const;

export default async function SigninUnavailable({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const [{ reason }, { d }] = await Promise.all([searchParams, getI18n()]);
  const s = d.signin;
  const known = REASONS.find((r) => r === reason);
  const message = known ? s[known] : s.unavailable;
  return (
    <Prose kicker={s.kicker} title={s.title}>
      <p>{message}</p>
      <p>{s.stillWorks}</p>
      <div className="flex flex-wrap gap-3">
        {oidcSettings() && (
          <a href="/auth/login" className="btn btn-primary">
            {s.tryAgain}
          </a>
        )}
        <Link href="/games" className="btn btn-secondary">
          {d.common.browseGames}
        </Link>
      </div>
    </Prose>
  );
}
