# Status — milestone 1 (2026-11-12)

Legend: **COMPLETE** built and tested · **PARTIAL** built, with a stated gap · **NOT IMPLEMENTED** ·
**NOT VERIFIED** built but not checked where it matters.

## Deliverables

| # | Deliverable | State | Evidence / gap |
|---|---|---|---|
| 1 | Portal source code | COMPLETE | This repo, own workspace; Rfun and SCRAPLINE untouched |
| 2 | Homepage | COMPLETE | Featured hero (real clips), bento, play-now list, Rfun band, categories, release log; e2e + screenshots at 1440/1280/768/390 |
| 3 | Product catalog | COMPLETE | DB-backed, search/filters in URL, empty/loading states, public API; unit + e2e |
| 4 | Title pages | COMPLETE | Media, gallery, controls, details incl. operator fields, related; unpublished → real 404 |
| 5 | Rfun integration | PARTIAL | Showcase + launch to its site work (e2e with the site stubbed). Shared login with Rfun not implemented (needs Rfun changes) |
| 6 | Multiplayer integration | PARTIAL | Catalog entry, real captures, launch to https://2dgame-8ds5.vercel.app (e2e with the site stubbed). No "back to portal" link inside the game |
| 7 | Shared authentication | PARTIAL | OIDC relying party with PKCE/nonce/UserInfo, sessions, admin roles, account deletion: tested with the dev IdP. Production IdP not chosen; product linking not implemented |
| 8 | Recharge API contract | COMPLETE (proposal) | docs/RECHARGE_CONTRACT.md; webhook, state machine, idempotency, reconciliation tested. Real provider: NOT IMPLEMENTED |
| 9 | Admin panel | COMPLETE | Product CRUD with validation, publish/status/feature toggles, categories, health probes, audit log; e2e |
| 10 | Local development | COMPLETE | No Docker: PGlite + dev IdP; README |
| 11 | Production deployment config | PARTIAL | vercel.json, migrations, seed, env reference; production build and node-postgres path tested locally. Not deployed (needs your OK) |
| 12 | Architecture docs | COMPLETE | docs/ARCHITECTURE.md |
| 13 | Acquirer technical summary | COMPLETE (draft) | docs/ACQUIRER_SUMMARY.md, implemented vs planned, nothing fabricated |
| 14 | Automated test results | COMPLETE | Below |
| 15 | Known limitations | COMPLETE | Below |
| 16 | Next milestones | COMPLETE | Below |
| — | Additional game | COMPLETE | Ring Shift: original, embedded, sandboxed; plays on phone and desktop |

## Test results (this run)

- `npm run typecheck`: clean (TypeScript strict, `noUncheckedIndexedAccess`).
- `npm test`: **44/44 passed** (5 files). Launch policy and open-redirect cases, `returnTo`
  sanitising, webhook signature (tamper, wrong secret, stale both ways, malformed, rotation),
  recharge lifecycle (catalog price, duplicate events, double success, amount/currency mismatch,
  refund and reversal revoke, illegal transitions, provider isolation, time passes), catalog
  filters/visibility/ordering, admin role rule, rate limiter.
- `npm run test:e2e`: **20/20 passed** (desktop 1440×900 + Pixel 7), against `next dev` with the dev
  IdP and the sandbox, in-memory DB:
  home → Games → Multiplayer → detail → launch SCRAPLINE → back; Rfun launch to its own site;
  hero keyboard switching; search + empty state; embedded game in a sandboxed frame; OIDC sign-in,
  admin unpublish/republish (public page 404 while unpublished), audit log, sign-out; non-admins get
  404; sandbox recharge confirmed only via the signed webhook; bad launch/webhook/session inputs
  refused; nonce CSP present; no horizontal overflow on 7 pages at phone width; mobile menu;
  desktop-only game not launchable from a phone; phone-capable game playable from a phone.
- Manual checks: production build (`next build`) compiles; `next start` in production mode
  hydrates under the nonce CSP (hero tabs, search, embedded game); sandbox and plain-http IdP are
  refused in production; migrations + seed + server through `node-postgres` (PGlite wire server
  standing in for Postgres).

## NOT VERIFIED

- That https://2dgame-8ds5.vercel.app currently serves SCRAPLINE 0.9.0 (features listed come from
  the repository at 0.9.0) and that https://rframe.vercel.app is up: this environment cannot reach
  them. The admin overview probes both health endpoints live once deployed.
- A real PostgreSQL server (tested through a Postgres-protocol stand-in) and a real hosted IdP.
- Real phones and Safari (tested with Chrome device emulation only).
- Performance on low-end hardware; Lighthouse not run.
- Shared rate limiting through Upstash (code path written, not exercised).

## Known limitations

- Products opened by redirect have no in-product "back to portal" link yet.
- Rfun has its own accounts; one login across the portal and Rfun needs the IdP decision and an Rfun change.
- Entitlements for Rfun stay `delivery = pending`: Rfun has no grant endpoint yet.
- Media can only be assigned by path (files in `public/media`); no upload to a bucket.
- Legal pages say what is pending; company, support e-mail, terms and age ratings must come from the business.
- Pages are rendered per request (needed for the nonce CSP); add caching if traffic grows.
- The brand name is a placeholder; no domain was chosen or registered.

## Recommended next milestones

1. Choose the identity provider (docs/ARCHITECTURE.md §5) and deploy the portal to a preview.
2. Agree the recharge contract with the payments team; switch `RECHARGE_PROVIDER=http` in a test environment.
3. In Rfun (with its owners): "Sign in with RWorld", explicit account linking, entitlement grant endpoint.
4. In SCRAPLINE: an optional "Back to RWorld" link (only when opened from the portal).
5. Fill in operator, seller of record, countries and age ratings per product; publish legal pages.
6. Media upload to a bucket from the admin; real-device and Lighthouse pass.

## Redesign — light design system (2026-11-13)

Visual system replaced (see docs/DESIGN_SYSTEM.md); no backend, schema, auth, launch, recharge or
admin logic changed. Rfun's repository and deployment were not touched; the portal's `/rfun` page
was reduced to a gateway and still launches `https://rframe.vercel.app/` through `/play/rfun`.

- `npm run typecheck`: clean. `npm test`: 44/44. `npm run test:e2e`: 20/20 (assertions updated for
  the new hero heading and card-based catalog; behaviour under test unchanged). `next build`: compiles.
- Production mode (`next start`): all public pages 200, no console errors, hero tabs work under the
  nonce CSP, Archivo served with the width axis.
- Screenshots reviewed: home at 1440 / 1280 / 390, catalog 1440 / 390, SCRAPLINE page 1440 / 390,
  Rfun gateway, support, privacy, profile (signed in and out), arcade, admin overview / products /
  edit, mobile menu open, keyboard focus, card hover, empty search. No horizontal overflow at any width.
- Not verified: real phones and Safari, Lighthouse scores, colour contrast of the in-game media
  (owned by the games).
