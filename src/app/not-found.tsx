import Link from "next/link";
import { RingMark } from "@/components/Logo";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { d } = await getI18n();
  return (
    <div className="page flex min-h-[60svh] flex-col items-start justify-center py-20">
      <span className="text-ink"><RingMark size={56} spin /></span>
      <h1 className="mt-6 text-h1">{d.notFound.title}</h1>
      <p className="mt-3 text-body-lg text-ink-2">{d.notFound.body}</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="btn btn-primary">
          {d.notFound.goDiscover}
        </Link>
        <Link href="/games" className="btn btn-secondary">
          {d.common.browseGames}
        </Link>
      </div>
    </div>
  );
}
