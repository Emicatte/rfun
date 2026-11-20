import Link from "next/link";
import { IconArrow } from "./icons";

/** Section opener: small label, h2, optional lead and one link. Titles are h2-sized, never page-sized. */
export function SectionHeader({
  id,
  eyebrow,
  title,
  lead,
  link,
  tone = "light",
}: {
  id: string;
  eyebrow?: string;
  title: string;
  lead?: string;
  link?: { href: string; label: string };
  tone?: "light" | "media";
}) {
  const media = tone === "media";
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl">
        {eyebrow && <p className={`eyebrow ${media ? "!text-on-media-2" : ""}`}>{eyebrow}</p>}
        <h2 id={id} className={`mt-2 text-h2 ${media ? "text-on-media" : "text-ink"}`}>
          {title}
        </h2>
        {lead && <p className={`mt-3 text-body-lg ${media ? "text-on-media-2" : "text-ink-2"}`}>{lead}</p>}
      </div>
      {link && (
        <Link href={link.href} className={`btn btn-text ${media ? "text-on-media hover:text-white" : ""}`}>
          {link.label} <IconArrow size={16} />
        </Link>
      )}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { href: string; label: string } }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
      <p className="text-h4">{title}</p>
      <p className="mt-2 text-body-sm text-ink-2">{body}</p>
      {action && (
        <Link href={action.href} className="btn btn-secondary mt-6">
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** A sentence with one link in it: the template's {link} is replaced by the link (word order differs by language). */
export function Linked({ template, href, label, className = "link" }: { template: string; href: string; label: string; className?: string }) {
  const [before, after = ""] = template.split("{link}");
  return (
    <>
      {before}
      <Link href={href} className={className}>
        {label}
      </Link>
      {after}
    </>
  );
}
