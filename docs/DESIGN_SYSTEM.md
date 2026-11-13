# Design system — "Daylight Editorial" (2026-11-13)

Replaces "Night Orbit" (near-black stage, fluorescent volt accent, Unbounded + Hanken Grotesk).
Tokens live in `src/app/globals.css` (`@theme`); there are no other colour or type definitions.

## Why it changed (audit of Night Orbit)

| Problem | Where | Fix |
|---|---|---|
| Wide display face (Unbounded) on every heading read as a gaming template | all pages | One family, Archivo; headings slightly expanded via its width axis |
| Black + volt everywhere; no contrast budget left for media | globals, every component | Light surfaces; dark only for media windows and one spotlight band |
| Full-viewport hero with heavy scrims | `FeaturedHero` | Split hero: platform statement left, contained media panel right (~600px tall) |
| Same three products in four near-identical sections | home | "Choose how you want to play" by experience type, one spotlight, Rfun gateway, browse + release log |
| Ad-hoc sizes (`text-[clamp(…)]`, `text-3xl`) | ~30 places | Named type scale |
| Pill buttons and chips everywhere | buttons, filters | 10px-radius buttons, 8px segmented filters |
| `/rfun` rebuilt Rfun's own marketing (four-step flow, eleven-image gallery) | `rfun/page.tsx` | Gateway: what it is, verified capabilities, six samples, "Open Rfun" |

## Colour

| Token | Value | Use |
|---|---|---|
| `bg` / `surface` / `surface-2` | `#F7F8F6` / `#FFFFFF` / `#EFF1F3` | page, cards and bands, wells |
| `line` / `line-strong` | `#E0E4E8` / `#CBD1D7` | dividers / control borders |
| `ink` / `ink-2` | `#19212A` / `#5F6975` | text (15.3:1) / secondary text (5.2:1 on bg) |
| `ink-3` | `#8A939D` | non-text only (inactive icons) |
| `accent` / `accent-hover` | `#C8264F` / `#A81F42` | primary action, active nav, links, logo orbit (white on accent 5.5:1) |
| `success` / `warning` / `danger` (+ `-soft`) | `#17805A` / `#9A5A00` / `#C22B2B` | status, notices, destructive actions |
| `media` / `media-2` / `on-media` / `on-media-2` | `#171B23` / `#222834` / `#F2F3F5` / `#AEB6C1` | dark windows for gameplay, video, the arcade stage |

Crimson was chosen after rendering cobalt, jade, violet and coral side by side: it is the only one that is
clearly distinct from Rfun (ultramarine `#2F3CFF`) and SCRAPLINE (orange `#FF7A2E`), so the umbrella
never looks like one of its products. Status never uses the accent; it uses a dot plus a word.

## Type (Archivo variable, wght 100–900, wdth 62–125)

| Role | Class | Size | Notes |
|---|---|---|---|
| Display | `text-display font-display` | 40 → 62px | home hero only, wdth 112 |
| H1 | `text-h1 font-display` | 34 → 52px | one per page |
| H2 | `text-h2` | 26 → 34px | section titles |
| H3 / H4 | `text-h3` / `text-h4` | 22 / 18px | card and sub-section titles |
| Body L / Body / Body S | `text-body-lg` / `text-body` / `text-body-sm` | 18 / 16 / 14px | line-height 1.6 / 1.6 / 1.5 |
| Label / Caption | `text-label` / `text-caption` | 13px | label 600, sentence case (no uppercase) |

Headings get `font-stretch: 108%` globally; text measure is capped (`max-w-[68ch]` for long copy).
Archivo was picked from six rendered candidates (Archivo, Onest, Inter Tight, Manrope, Schibsted
Grotesk, Familjen Grotesk); Geist/Inter Tight read as stock SaaS, and Rfun already uses Bricolage +
Instrument Sans.

## Layout and spacing

4px base. Page container `.page`: max 1280px content, gutters 20 / 32 / 48px. Section rhythm
`--section-y` 56 → 104px. Header 64px, sticky, translucent. Radii 8 / 10 / 16 / 20px. Shadows:
`--shadow-card`, `--shadow-lift` (hover), `--shadow-pop` (media panels, menus).

## Components

`.btn` + `btn-primary | btn-secondary | btn-text | btn-on-media | btn-danger` (44px; `btn-sm` 36px),
`.filter`, `.card` + `.card-interactive`, `.media` + `.media-zoom` + `.media-tag`, `.field`,
`.notice-*`, `.table-plain`, `.eyebrow`. React: `Logo`/`RingMark`, `SectionHeader`, `EmptyState`,
`ProductCard` (regular and wide), `FeaturedPanel`, `PlayButton` (device-aware, marks external sites),
`StatusBadge`, `DeviceList`.

## Logo

Ring with an orbiting body cut out of it (the gap makes it read as motion). The ring takes the text
colour; the orbit is the only accent. Wordmark: Archivo 760, wdth 115, tracking −3.5%.
Files: `src/components/Logo.tsx` (`tone="ink" | "light"`), `public/brand/rworld-mark-{light,dark}.svg`,
`src/app/icon.svg` (favicon on an ink tile). The wordmark is live text in Archivo; an outlined SVG
wordmark is not produced yet.

## Motion

Durations 140 / 220 / 380ms, ease-out `cubic-bezier(.2,.8,.2,1)`, transform and opacity only:
nav underline scales in, cards lift 2px, media zooms 3% on hover, hero content fades up on switch,
mobile menu slides down, dialogs fade up. Everything collapses under `prefers-reduced-motion`; clips
never autoplay then.
