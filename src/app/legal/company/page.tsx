import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Company information" };

export default function CompanyPage() {
  return (
    <Prose kicker="Legal" title="Company information">
      <p className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-warn">
        The legal entity operating {BRAND.name}, its registered address and registration numbers have not been published yet.
      </p>
      <p>Each title&apos;s page lists who owns it, who operates it and who sells any recharge for it, as soon as those details are confirmed.</p>
    </Prose>
  );
}
