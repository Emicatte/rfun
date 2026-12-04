# Design system — "Field Notes" (2026-11-13, second pass)

Replaces "Daylight Editorial" (crimson accent, Archivo with an expanded width axis, dark media
panels). Tokens live in `src/app/globals.css` (`@theme`); there are no other colour or type
definitions. Homepage art direction (which picture and tint represents each title) lives in
`src/content/showcase.ts`.

## What changed and why

| Feedback / problem | Fix |
|---|---|
| Magenta-crimson accent felt loud and unrelated to the content | One accent, deep forest green `#285A4A`; no magenta anywhere in the portal UI (logo, favicon, focus, selection included) |
| Hero was a text block next to a large dark "dashboard" screenshot | Statement row on top, then a shelf of four titles at a shared height, each as wide as its own artwork (landscape SCRAPLINE, phone-shaped Pizza Panic and DominoBreak, a portrait Rfun sample) |
| Large dark containers around media | Media sits on the page with a soft shadow; titles get a light tint taken from their artwork (`ProductArt`). Dark is left for the game stage and the screenshot viewer |
| Featured titles all looked alike | Each title has its own tint and art; portrait games stand up like a phone, landscape art sits inset |
| Repeated sections | Home has five sections with one job each: everything at a glance, multiplayer, games that play right here (+ categories), creative tools, new on RWorld |
| Width-axis headings (Archivo 108–115%) read as a template | Onest, normal width, weight and size carry the hierarchy |

## Colour

| Token | Value | Use |
|---|---|---|
| `bg` / `surface` / `surface-2` / `surface-3` | `#F7F6F2` / `#FFFFFF` / `#EFEFEA` / `#E6E7E1` | page, cards and bands, wells, image placeholders |
| `line` / `line-strong` | `#DEE3DC` / `#C8CFC7` | dividers / emphasised dividers |
| `field` | `#8D978F` | input and control boundaries (3:1 on white) |
| `ink` | `#202824` | text, 14:1 on bg |
| `ink-2` | `#616C66` | secondary text: 5.0:1 on bg, 4.7:1 on surface-2 (the brief's `#68736D` measured 4.27:1 on surface-2, so it was darkened one step) |
| `ink-3` | `#7A847E` | large text, icons, decoration only |
| `accent` / `accent-hover` / `accent-soft` | `#285A4A` / `#1F463A` / `#E7EEE8` | primary action, active nav and filters, links, logo ring; white on accent 7.9:1; accent on soft 6.7:1 |
| `warm` / `warm-ink` / `warm-soft` | `#CDA77C` / `#8A6A44` / `#F3EBDF` | sparingly: the logo's dot, the "Latest" marker. `warm` is never text |
| `success` / `warning` / `danger` (+ `-soft`) | `#1F7A50` / `#8A5300` / `#B3261E` | status, notices, destructive actions (all ≥ 5.3:1) |
| `media` / `media-2` / `on-media` / `on-media-2` | `#191D1B` / `#232825` / `#F2F4F1` / `#B9C4BE` | arcade stage and screenshot viewer only |

Title tints (homepage, catalog, product pages): SCRAPLINE `#E3E7E2`, Rfun `#ECE5D8`,
Ring Shift `#E5E3EE`, each other title its own in `src/content/showcase.ts`; titles without one use `#EFEFEA`.

## Type (Onest variable, OFL, wght 100–900)

Chosen by rendering the same hero, nav, buttons and catalog card in Archivo, Geist, Inter Tight,
Onest and Manrope on the new palette. Geist read as stock developer tooling; Inter Tight was
cramped at display sizes and narrow in body copy; Manrope looked light at heading weights; Archivo
needed its width axis to have a voice. Onest keeps a friendly, contemporary character at display
sizes and stays plain and legible at 13–16px.

| Role | Class | Size | Line height / tracking / weight |
|---|---|---|---|
| Display | `text-display` | 33 → 72px | 1.0 / −3.8% / 650 (home only) |
| H1 | `text-h1` | 36 → 54px | 1.04 / −3.3% / 650 |
| H2 | `text-h2` | 27 → 38px | 1.1 / −2.8% / 640 |
| H3 / H4 | `text-h3` / `text-h4` | 21 → 24 / 18px | 1.2 / 1.3, 620 / 600 |
| Body L / Body / Body S | `text-body-lg` / `text-body` / `text-body-sm` | 17 → 19 / 16 / 14px | 1.6 / 1.6 / 1.5 |
| Label / Caption | `text-label` / `text-caption` | 13px | label 600, sentence case |

Nav links 16px / 500. Long copy is capped at `max-w-[68ch]`.

## Layout and spacing

4px base. `.page`: max 1280px content, gutters 20 / 32 / 48px; 12-column grids on large screens.
Section rhythm `--section-y` 56 → 104px; bands alternate page and white surface. Header 68px,
sticky, translucent. Radii 8 / 10 / 16 / 20px (12px for phone-shaped screens). Shadows:
`--shadow-card`, `--shadow-lift` (hover), `--shadow-media` (artwork), `--shadow-pop` (menus).

## Components

`.btn` + `btn-primary | btn-secondary | btn-soft | btn-text | btn-on-media | btn-danger`
(44px; `btn-sm` 36px; `btn-lg` 52px for the main Play on title pages), `.filter` (active = accent),
`.card` + `.card-interactive`, `.media` (+ `.media-dark`, `.media-zoom`, `.media-tag`), `.field`,
`.notice-*`, `.table-plain`, `.eyebrow`, `.shelf`. React: `Logo`/`RingMark`, `SectionHeader`,
`EmptyState`, `ProductArt` (art on its tint), `ProductCard` (`size="md" | "lg"`, with a direct
Play/Open), `PlayButton` (device-aware, marks external sites), `StatusBadge`, `DeviceList`.

Catalog: unfiltered, the first two titles (featured order) lead in a larger row and the rest follow
in a three-column grid, so it reads as curated with five titles and still works with fifty.

## Logo

Ring with an orbiting body cut out of it. On light surfaces the ring is the forest-green accent and
the dot the warm sand; on dark ones the ring turns white. Wordmark: Onest 700, tracking −4%.
Files: `src/components/Logo.tsx`, `public/brand/rworld-mark-{light,dark}.svg`, `src/app/icon.svg`
(white ring and sand dot on a green tile).

## Motion

Durations 140 / 220 / 380ms, ease-out `cubic-bezier(.2,.8,.2,1)`, transform and opacity only.
Page openers fade up 8px, the shelf staggers by 70ms (`--d`), artwork rises 4–6px on hover or
focus, cards lift 2px, media zooms 3%, nav underline scales in, the mobile menu slides down, dialogs
fade up. Under `prefers-reduced-motion` every animation and transition collapses to 1ms and the
hover transforms are removed; clips never autoplay then.
