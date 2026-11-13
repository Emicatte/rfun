# Technical summary for acquiring partners (draft)

Prepared from the code and configuration as of 2026-11-12. It separates what is **implemented**
from what is **planned**. Where a fact is not established it says so.

## Not available, not claimed

No transaction volume, revenue, user statistics, merchant agreements, licences, regulatory
approvals or compliance certifications exist or are claimed. **No payments have been processed
through the platform.** The operating legal entity and the seller of record for each product are
not yet specified in the system.

## Platform

A web portal (working name RWorld) where users discover browser games and an AI creative tool,
sign in once, and open each product. Each product is a separate application with its own site.

| Product | What it is | Status | Account | Devices |
|---|---|---|---|---|
| SCRAPLINE | Multiplayer top-down arena shooter in the browser (also co-op and party modes) | Live, free to play | None (callsign on device) | Computer |
| Rfun | AI image and video creation studio | Live; paid plans built but switched off | Own Rfun account | All |
| Ring Shift | One-button arcade game, runs inside the portal | Live, free | None | All |
| Pizza Panic | Pizza-making game against the clock (Unity WebGL build, v1.4), runs inside the portal from a separate games host | Live, free | None | All (tested with phone emulation) |
| DominoBreak | 3D domino-toppling arcade game (Unity WebGL build, v1.0, studio named in the build: StareOutGames), runs inside the portal from the games host | Live, free | None | All (tested with phone emulation) |

The two Unity games were supplied as compiled builds without source. Their authorship and
distribution rights must be confirmed by the business before they are offered publicly.

## Business model (planned)

Recharge-based, not subscriptions. A user buys a package for a specific product (e.g. AI
generation credits for Rfun, time-based access for a game). There is **no shared stored-value
wallet** and no transfer between users or products. Payments will be handled by a separate
recharge service; the portal never sees card data.

## User journey

Discover → title page (devices, controls, age rating if any, operator details) → Play/Open →
product's own site (or embedded game). For a recharge (planned): sign in → choose a package on
the title page → payment page of the recharge service → back to a status page that shows
"confirmed" only after the service's signed confirmation.

## Recharge and entitlement lifecycle

Implemented on the portal side and tested locally with a sandbox: pending transaction with the
catalog price → provider payment page → signed webhook (HMAC, ±5 min replay window, idempotent)
→ succeeded/failed → entitlement granted per product → refund or reversal revokes it.
Reconciliation endpoint for the payments team. Details: [RECHARGE_CONTRACT.md](RECHARGE_CONTRACT.md).
Planned: delivery of entitlements into each product's own balance.

## Responsibilities (to be confirmed)

| Topic | Current state |
|---|---|
| Customer support | Support page exists; contact address not yet published |
| Refunds and disputes | Technical handling implemented (refund/reversal events revoke entitlements); policy and responsible entity not yet defined |
| Seller of record | Field per product in the catalog; empty until confirmed |
| Geographic restrictions | Field per product; none configured |
| Age classification | No ratings issued; titles show "Not yet rated" and content notes |

## Content and game mechanics

- SCRAPLINE: stylised top-down combat; one horror variant. In-match chests with random weapons
  are found on the map during play; **nothing random is sold**. XP and cosmetic unlocks are earned.
- Rfun: user prompts produce AI images and video; Rfun applies a prompt policy server-side before
  generation (per its architecture docs). Moderation policy documentation is Rfun's.
- Ring Shift: no violence, chat or purchases.
- Pizza Panic and DominoBreak: no violence or chat seen in testing. Pizza Panic's build includes
  Unity's in-app purchasing package; no store appeared and nothing can be bought through the
  portal (the games host blocks payment APIs and all outside connections).
- No gambling mechanics, no paid random rewards, no cash-out.

## Data protection and security

Passwords are held by the identity provider, not the portal. Sessions are opaque hashed tokens in
secure cookies. Per-request Content Security Policy, origin checks on state-changing requests,
rate limits, audit log, account deletion, data minimisation toward the payment provider (opaque
customer id). Full list: [ARCHITECTURE.md §7](ARCHITECTURE.md).

## Infrastructure

Next.js on Vercel (Frankfurt region), PostgreSQL (e.g. Neon), optional Upstash Redis for shared
rate limits. Rfun runs on its own Vercel project with Neon, Upstash and Cloudflare R2. SCRAPLINE
runs on Vercel in host mode (matches hosted by a player's browser). **Note:** Vercel's Hobby plan
does not allow commercial use; commercial operation requires a plan or host that does.

## Implemented vs planned

| Capability | State |
|---|---|
| Catalog, title pages, launches, admin | Implemented, tested |
| Shared sign-in (OIDC) | Implemented in the portal; production identity provider not chosen; not yet adopted by Rfun |
| Recharge boundary | Implemented and tested with a sandbox; real provider not connected |
| Entitlement delivery to products | Planned |
| Company, support and legal details | Pending business confirmation |
