import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/Prose";

export const metadata: Metadata = { title: "Sign-in" };

const MESSAGES: Record<string, string> = {
  expired: "The sign-in took too long or was already used. Please start again.",
  denied: "The sign-in could not be completed.",
  provider: "The sign-in service is not responding right now.",
  config: "Sign-in is not configured on this server.",
};

export default async function SigninUnavailable({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const message = (reason && MESSAGES[reason]) || "Sign-in is not available on this server yet.";
  return (
    <Prose kicker="Sign-in" title="We couldn't sign you in">
      <p>{message}</p>
      <p>Games and tools that don&apos;t need an account still work.</p>
      <div className="flex flex-wrap gap-3">
        <a href="/auth/login" className="btn btn-primary">
          Try again
        </a>
        <Link href="/games" className="btn btn-secondary">
          Browse games
        </Link>
      </div>
    </Prose>
  );
}
