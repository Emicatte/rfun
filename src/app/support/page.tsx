import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/Prose";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Support" };

export default function SupportPage() {
  return (
    <Prose kicker="Support" title="How can we help?">
      <p>
        {BRAND.supportEmail ? (
          <>
            Write to <a href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a>. Include the title, your device and browser, and what happened.
          </>
        ) : (
          <>A support contact address has not been published yet. Until it is, problems with a title can be reported from inside that title.</>
        )}
      </p>

      <h2>A game will not start</h2>
      <ul>
        <li>Check the devices listed on the title&apos;s page. SCRAPLINE needs a computer with a keyboard and mouse.</li>
        <li>Games that open on their own site (SCRAPLINE, Rfun Studio) run there; use the back button to return to {BRAND.name}.</li>
        <li>Games that play inside {BRAND.name} (Pizza Panic, DominoBreak, Ring Shift) keep scores and progress in the browser you play in. Clearing site data removes them.</li>
        <li>If a game inside {BRAND.name} stays on its loading screen, use Restart above the game, or try a browser with WebGL turned on.</li>
        <li>SCRAPLINE matches are hosted by the browser of the player who created the arena. If that player leaves, the match ends.</li>
      </ul>

      <h2>Accounts</h2>
      <ul>
        <li>Your {BRAND.name} account is used to sign in here. Each product keeps its own data.</li>
        <li>Rfun Studio has its own account and is not linked to {BRAND.name} yet.</li>
        <li>You can delete your {BRAND.name} account from <Link href="/profile">your account page</Link>.</li>
      </ul>

      <h2 id="recharges">Recharges</h2>
      <ul>
        <li>Recharges are not available yet. When they are, payment will be handled by a dedicated recharge service and each title will say who sells it.</li>
        <li>A recharge is confirmed only when the recharge service tells us the payment went through. Refunds and disputes will follow the terms of the seller named on the title.</li>
      </ul>
    </Prose>
  );
}
