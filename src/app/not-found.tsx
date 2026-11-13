import Link from "next/link";
import { RingMark } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="page flex min-h-[60svh] flex-col items-start justify-center py-20">
      <span className="text-ink"><RingMark size={56} spin /></span>
      <h1 className="mt-6 text-h1 font-display">Nothing in orbit here.</h1>
      <p className="mt-3 text-body-lg text-ink-2">That page doesn&apos;t exist, or it isn&apos;t public.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="btn btn-primary">
          Go to Discover
        </Link>
        <Link href="/games" className="btn btn-secondary">
          Browse games
        </Link>
      </div>
    </div>
  );
}
