import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Company information" };

export default function CompanyPage() {
  return (
    <Prose kicker="Legal" title="Company information">
      <p className="rounded-xl border notice notice-warning">
        The legal entity operating {BRAND.name}, its registered address and registration numbers have not been published yet.
      </p>
      <p>Each title&apos;s page lists who owns it, who operates it and who sells any recharge for it, as soon as those details are confirmed.</p>
    </Prose>
  );
}
