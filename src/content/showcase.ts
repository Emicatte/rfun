import type { MediaRef } from "@/server/db/schema";

/**
 * Homepage art direction: for each title, the picture that represents it best at a glance and a
 * light tint drawn from its own artwork, so each one looks like itself rather than like a card
 * in a grid. Every image here is real media already listed on the title's page. Titles without
 * an entry fall back to their cover and a neutral tint.
 */
export type Showcase = { tint: string; art: Required<Pick<MediaRef, "src" | "alt" | "width" | "height">> & { label?: string } };

export const SHOWCASE: Record<string, Showcase> = {
  scrapline: {
    tint: "#e3e7e2",
    art: {
      src: "/media/scrapline/neon-district-firefight.webp",
      alt: "SCRAPLINE: a top-down night street in the Neon District, a player firing near neon signs.",
      width: 1600,
      height: 900,
      label: "In-engine capture",
    },
  },
  "pizza-panic": {
    tint: "#f4e4c9",
    art: { src: "/media/pizza-panic/pizza-ready.webp", alt: "Pizza Panic: a pizza with sauce, cheese and onion on the counter, a customer waiting.", width: 480, height: 848 },
  },
  rfun: {
    tint: "#ece5d8",
    art: {
      src: "/media/rfun/hero-portrait.webp",
      alt: "An Rfun Studio sample: portrait of a silver-haired woman in a cream coat against a sunlit wall.",
      width: 1120,
      height: 1400,
      label: "AI sample",
    },
  },
  dominobreak: {
    tint: "#dde7f5",
    art: { src: "/media/dominobreak/domino-field.webp", alt: "DominoBreak: a field of yellow dominoes, a few red and blue, the ball rolling between them.", width: 450, height: 800 },
  },
  jellymerge: {
    tint: "#e7e0f6",
    art: { src: "/media/jellymerge/title-screen.webp", alt: "JellyMerge: two cyan jellies on a C-shaped track, Swipe to start.", width: 480, height: 848 },
  },
  "emoji-down-the-hill": {
    tint: "#dff0fb",
    art: { src: "/media/emoji-down-the-hill/title-screen.webp", alt: "Emoji Down The Hill: an emoji on top of a hill of green blocks.", width: 480, height: 848 },
  },
  shootyclocks: {
    tint: "#fff1d6",
    art: { src: "/media/shootyclocks/title-screen.webp", alt: "ShootyClocks title screen.", width: 448, height: 848 },
  },
  "endless-turns": {
    tint: "#fbeec2",
    art: { src: "/media/endless-turns/first-turn.webp", alt: "EndlessTurns: a ball turning the corner of a dark blue wall, on yellow.", width: 480, height: 848 },
  },
  minesweeping: {
    tint: "#dfe4f0",
    art: { src: "/media/minesweeping/numbers.webp", alt: "Minesweeping: a board with numbers uncovered among blue tiles.", width: 480, height: 853 },
  },
  "stack-it": {
    tint: "#dcecf2",
    art: { src: "/media/stack-it/stacking.webp", alt: "Stack It: a small tower of blue blocks.", width: 480, height: 853 },
  },
  "bicycles-race": {
    tint: "#e4f3df",
    art: { src: "/media/bicycles-race/riding.webp", alt: "Bicycles Race: a cyclist on a highway among cars.", width: 480, height: 848 },
  },
  "ball-sort": {
    tint: "#e3efe9",
    art: { src: "/media/ball-sort/sorting.webp", alt: "Ball Sort: four glass tubes of coloured balls.", width: 480, height: 848 },
  },
  "rainbow-jump": {
    tint: "#f3dcea",
    art: { src: "/media/rainbow-jump/climbing.webp", alt: "Rainbow Jump: a white ball between pink bars and squares.", width: 480, height: 848 },
  },
  tomino: {
    tint: "#dde5f0",
    art: { src: "/media/tomino/stacking.webp", alt: "Tomino: a stack of falling blocks in the well.", width: 480, height: 848 },
  },
  "arrow-escape": {
    tint: "#dde3f3",
    art: { src: "/media/arrow-escape/level-2.webp", alt: "Arrow Escape: a crowd of blue arrows inside a frame.", width: 480, height: 848 },
  },
  "color-connect-3d": {
    tint: "#ecdde8",
    art: { src: "/media/color-connect-3d/level-1.webp", alt: "Color Connect 3D: a pink frame with yellow blocks.", width: 480, height: 848 },
  },
  "card-stack": {
    tint: "#e7e3ef",
    art: { src: "/media/card-stack/stacks.webp", alt: "Card Stack: three stacks of coloured cards on a grey table.", width: 480, height: 848 },
  },
  "hexagon-stack": {
    tint: "#e1e6f1",
    art: { src: "/media/hexagon-stack/board.webp", alt: "Hexagon Stack: hexagon stacks on a grey board.", width: 480, height: 848 },
  },
  "ring-shift": {
    tint: "#e5e3ee",
    art: { src: "/media/ring-shift/ring-shift.webp", alt: "Ring Shift: a ship on a glowing double orbit with incoming debris.", width: 1600, height: 900 },
  },
};

export const NEUTRAL_TINT = "#efefea";

type WithMedia = { slug: string; cover: MediaRef | null; thumbnail: MediaRef };

/** The title's art direction, or its cover on a neutral tint. */
export function showcaseFor(p: WithMedia): Showcase {
  const own = SHOWCASE[p.slug];
  if (own) return own;
  const img = p.cover ?? p.thumbnail;
  return { tint: NEUTRAL_TINT, art: { src: img.src, alt: img.alt, width: img.width ?? 1600, height: img.height ?? 900 } };
}
