import type { Metadata } from "next";
import { Prose } from "@/components/Prose";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy" };

/** A factual inventory of what this portal stores, kept in step with src/server/db/schema.ts. */
export default function PrivacyPage() {
  return (
    <Prose kicker="Legal" title="Privacy">
      <p className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-warn">
        Draft. The data controller&apos;s identity and contact details will be added once the operating company is confirmed. The list below
        describes what the {BRAND.name} portal itself stores today.
      </p>
      <h2>What we store</h2>
      <ul>
        <li>From your sign-in provider: an account identifier, your e-mail address and whether it is verified, and your display name.</li>
        <li>Sessions: a hashed session token, when it was created, last used and when it expires. The token itself is only in your browser.</li>
        <li>Recharges (when available): the product, package, amount, currency, status and the recharge service&apos;s reference. No card details ever reach us.</li>
        <li>Security records: sign-ins, account deletion and administrative changes to the catalog.</li>
      </ul>
      <h2>What we do not store</h2>
      <ul>
        <li>Passwords: your sign-in provider handles them.</li>
        <li>Payment card or bank details.</li>
        <li>Your activity inside products. SCRAPLINE and Rfun keep their own data under their own policies.</li>
      </ul>
      <h2>Cookies</h2>
      <ul>
        <li>A session cookie when you sign in, and a short-lived cookie during sign-in. Both are strictly necessary. There are no advertising or analytics cookies.</li>
        <li>Your best score in browser games is kept in your browser&apos;s local storage.</li>
      </ul>
      <h2>Deleting your data</h2>
      <p>You can delete your account from your account page. Recharge records are kept for accounting without your identity.</p>
    </Prose>
  );
}
