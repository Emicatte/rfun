import Link from "next/link";
import { RingMark } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="shell flex min-h-[60svh] flex-col items-start justify-center py-20">
      <RingMark size={56} spin />
      <h1 className="mt-6 text-[clamp(2.4rem,6vw,4.5rem)] font-extrabold">Nothing in orbit here.</h1>
      <p className="mt-4 text-mute">That page doesn&apos;t exist, or it isn&apos;t public.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="btn btn-primary">
          Go to Discover
        </Link>
        <Link href="/games" className="btn btn-ghost">
          Browse games
        </Link>
      </div>
    </div>
  );
}
