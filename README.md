# Rfun portal (rfun.io; called RWorld until 2026-11-20)

The central discovery, identity and access layer for an entertainment ecosystem, published as
**Rfun** at https://www.rfun.io (rfun.io redirects there). It does not replace any product:
**Rfun Studio** (the AI image and video studio, whose own site still calls itself Rfun) and
**SCRAPLINE** stay independent apps on their own sites; the portal catalogs them, launches them
safely, gives users one account, and prepares the boundary with an external recharge service.
The name comes from `src/lib/brand.ts` (`NEXT_PUBLIC_BRAND_NAME`, default "Rfun"). Internal
identifiers keep the old name (`rworld:*` message types and storage keys, the Vercel projects
`rworld-portal` and `rworld-games`), so saved scores and deployments are untouched.

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 (light design system, Archivo) · PostgreSQL via Drizzle
(PGlite locally, no Docker) · OpenID Connect (openid-client) · Vitest · Playwright.

## Quick start

```bash
npm install
cp .env.example .env.local          # dev identity provider + optional sandbox recharges
npm run dev:idp                     # terminal 1: DEVELOPMENT-ONLY OpenID provider on :4400
npm run dev:games                   # terminal 2: games host (Unity builds) on :3400
npm run dev                         # terminal 3: portal on http://localhost:3000
```

The database is created in `var/pglite` and seeded on first request (categories and the five
real products). Sign in with any username; `admin@dev.rworld.test` is an admin (see
`ADMIN_EMAILS`). To try the recharge boundary locally, add `RECHARGE_PROVIDER=sandbox` and a
32+ character `RECHARGE_WEBHOOK_SECRET`: a page labelled SANDBOX stands in for the payment
service and sends signed webhooks to the real endpoint. Delete `var/pglite` to reset.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `npm run dev:idp` / `npm run dev:games` | Portal / development identity provider / games host |
| `npm run games:vercel-json` | Regenerate `games-host/vercel.json` from `games-host/headers.mjs` (set `PORTAL_ORIGINS`) |
| `npm run build` / `npm start` | Production build / server |
| `npm run typecheck` | TypeScript strict |
| `npm test` | Unit tests (Vitest): launch policy, catalog, webhook signatures, recharge state machine |
| `npm run test:e2e` | Browser tests (Playwright) against `next dev` + the dev IdP + the sandbox + the games host, WebGL through SwiftShader. Uses Playwright's Chromium, or set `PW_CHROME_PATH` |
| `npm run db:generate` | New SQL migration from `src/server/db/schema.ts` |
| `npm run db:migrate` / `npm run db:seed` | Show migration / seed status; with `--apply --confirm-host <host>` apply migrations (`MIGRATION_DATABASE_URL`, direct) / insert missing catalog rows (`DATABASE_URL`). Never run by a deploy |

## Layout

```text
src/app/                 pages and route handlers
  page.tsx               Discover (home)
  games/                 catalog (search, filters in the URL) and title pages
  rfun/                  Rfun showcase; Rfun itself opens on its own site
  play/[slug]            every launch goes through here (checked against the launch policy)
  arcade/[slug]          embedded same-site games in a sandboxed iframe
  auth/                  OIDC login (PKCE), callback, logout
  profile/               account, linked products, recharges, account deletion
  admin/                 catalog management, categories, integration health, audit log
  api/catalog/*          public catalog API
  api/recharge/*         recharge sessions, signed webhook, reconciliation
src/server/              database, catalog, launch policy, auth, recharge, rate limits, audit
src/i18n/                languages: config, dictionaries (dict/<lang>.ts), catalog translations (catalog/<lang>.ts)
public/embed/ring-shift  a small original game that validates the embedded mode
games-host/              separate origin serving the Unity WebGL builds (the Game Surge Studios games)
public/media/            real product media (labelled; see docs/ARCHITECTURE.md)
drizzle/                 SQL migrations
docs/                    architecture, recharge contract, acquirer summary, status
```

## Languages

English, Italian, Spanish (Latin America), Portuguese (Brazil), Turkish, Russian, German, French and
Arabic (right to left). URLs do not change with the language: the language menu links to the same
page with `?lang=xx`, `src/proxy.ts` stores the choice in the `lang` cookie (one year) and redirects
to the clean URL; without a choice the browser's Accept-Language decides, then English.

- Interface texts: `src/i18n/dict/en.ts` is the source; every other language has the same shape
  (TypeScript enforces it). Placeholders such as `{name}` and `{brand}`, plurals via `plural({...})`.
- Catalog texts stay in English in the database; `src/i18n/catalog/<lang>.ts` overlays them per
  title (slug) and per recurring phrase (exact English text). A title added in the admin shows in
  English until its translation is added there. Image descriptions (alt) and Rfun Studio's sample
  prompts stay in English; the games themselves keep their own language.
- In layouts use logical classes (`ms-`, `pe-`, `start-`, `text-start`) so Arabic mirrors.
- Checks: `tests/unit/i18n.test.ts` (keys, placeholders, plural forms, catalog coverage) and
  `tests/e2e/i18n.spec.ts` (every page in every language: lang/dir, no English left, no unfilled
  placeholders, no text cut off on a 360 px phone, recharge flow in Italian and Arabic).

## Add a game

1. Put its media in `public/media/<slug>/` (real screenshots only; say how they were captured).
2. Admin → Products → Add product: name, slug, categories, media, devices, controls.
3. Launch: its own site (`https://…`, origin added to `TRUSTED_LAUNCH_ORIGINS`), embedded
   (`/embed/<slug>/index.html`, static files that work under the embed CSP; the player page is `/arcade/<slug>`), or, for builds
   that need storage or special headers such as Unity WebGL, played here from the games host
   (`<GAMES_HOST_URL>/player.html?game=<id>`; see games-host/README.md).
4. Operator, seller of record, countries and age rating: fill in what is confirmed; leave the rest empty.
5. Optional: health URL, recharge packages (only once prices are decided).
6. Translations: add the title to `src/i18n/catalog/<lang>.ts` for each language (the unit test lists what is missing).
7. Check it on a phone and a computer, then set Status = Live and Visibility = Published.

No homepage code changes: the home page, catalog, categories and featured hero read the catalog.

## Deployment (live since 2026-11-13, showcase mode)

| | |
|---|---|
| Portal | https://rworld-portal.vercel.app (Vercel project `rworld-portal`, repo root) |
| Games host | https://rworld-games.vercel.app (Vercel project `rworld-games`, root directory `games-host`) |
| Source | GitHub `Emicatte/rfun`, branch `main`: every push redeploys both projects |

Showcase mode: no Postgres and no identity provider yet. The portal runs with
`RWORLD_ALLOW_PGLITE=1` and `RWORLD_DB=memory`, so each server instance builds its own in-memory
catalog; sign-in, admin and recharges stay off. The build (`npm run db:snapshot`) saves that
catalog database to `var/showcase-db.tar.gz`, so a cold server loads it in about a second instead of
creating it from nothing (about 6 s on Vercel); home and catalog show a placeholder at once while
they render. Other portal variables:
`APP_ORIGIN=https://www.rfun.io` (the domain since 2026-11-20; it was
`https://rworld-portal.vercel.app`), `GAMES_HOST_URL=https://rworld-games.vercel.app`.
The games host's `vercel.json` allows framing only by the portal's origins (regenerate it with
`PORTAL_ORIGINS="https://www.rfun.io https://rfun.io https://rworld-portal.vercel.app" npm run games:vercel-json`
if the portal's domain changes).

To go from showcase to the full product:
1. PostgreSQL (e.g. Neon from the Vercel Marketplace): set `DATABASE_URL`, remove `RWORLD_ALLOW_PGLITE`
   and `RWORLD_DB`; migrations then run before each build and the snapshot step does nothing.
2. Identity provider: register `https://<domain>/auth/callback`, set `OIDC_ISSUER`, `OIDC_CLIENT_ID`,
   `OIDC_CLIENT_SECRET`, `ADMIN_EMAILS`.
3. Upstash Redis for shared rate limits (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`).
4. Leave `RECHARGE_PROVIDER` unset until the payments team delivers the API (`http` mode).
5. The team is on Vercel Hobby, which does not allow commercial use: move to Pro before launch.

Docs: [architecture](docs/ARCHITECTURE.md) · [recharge contract](docs/RECHARGE_CONTRACT.md) ·
[acquirer technical summary](docs/ACQUIRER_SUMMARY.md) · [status and test results](docs/STATUS.md) · [design system](docs/DESIGN_SYSTEM.md)
