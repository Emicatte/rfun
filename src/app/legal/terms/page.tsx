import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <Prose kicker="Legal" title="Terms of service">
      <p className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-warn">
        Not yet published. The terms for {BRAND.name} will appear here once the operating company and its details are confirmed. Each product
        also has its own terms, published by that product.
      </p>
    </Prose>
  );
}
