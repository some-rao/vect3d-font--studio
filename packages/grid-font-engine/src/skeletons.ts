import type { CanonicalSkeleton } from "@vect3d/shared";

/**
 * Canonical skeletons for A-Z + 0-9 (PLAN.md §2.4, §4.4). Hand-authored
 * parametric parts in the 1000 UPEM box (y-up, baseline 0, cap height 700).
 * Skeletons are data — tune them here and propagation follows.
 *
 * Conventions: stem width 120, cap height 700. `arch` is an annulus sector;
 * with no angles it is the right half (-90..90), the bowl of B/D/P/R.
 * Angles are degrees CCW from +x.
 */
export const CANONICAL_SKELETONS: CanonicalSkeleton[] = [
  {
    glyph: "A",
    parts: [
      { type: "diagonal", x1: 170, y1: 0, x2: 400, y2: 700, w: 120 },
      { type: "diagonal", x1: 630, y1: 0, x2: 400, y2: 700, w: 120 },
      { type: "crossbar", x: 250, y: 300, w: 300, h: 100 },
    ],
  },
  {
    glyph: "B",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "arch", cx: 220, cy: 530, r: 170, w: 120 },
      { type: "arch", cx: 220, cy: 170, r: 170, w: 120 },
    ],
  },
  {
    glyph: "C",
    parts: [{ type: "arch", cx: 400, cy: 350, r: 300, w: 120, startDeg: 45, endDeg: 315 }],
  },
  {
    glyph: "D",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "arch", cx: 220, cy: 350, r: 350, w: 120 },
    ],
  },
  {
    glyph: "E",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "crossbar", x: 100, y: 600, w: 500, h: 100 },
      { type: "crossbar", x: 100, y: 300, w: 380, h: 100 },
      { type: "crossbar", x: 100, y: 0, w: 500, h: 100 },
    ],
  },
  {
    glyph: "F",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "crossbar", x: 100, y: 600, w: 500, h: 100 },
      { type: "crossbar", x: 100, y: 300, w: 380, h: 100 },
    ],
  },
  {
    glyph: "G",
    parts: [
      { type: "arch", cx: 400, cy: 350, r: 300, w: 120, startDeg: 45, endDeg: 315 },
      { type: "stem", x: 580, y: 150, w: 120, h: 200 },
      { type: "crossbar", x: 480, y: 250, w: 220, h: 100 },
    ],
  },
  {
    glyph: "H",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "stem", x: 580, y: 0, w: 120, h: 700 },
      { type: "crossbar", x: 100, y: 300, w: 600, h: 100 },
    ],
  },
  {
    glyph: "I",
    parts: [
      { type: "stem", x: 340, y: 0, w: 120, h: 700 },
      { type: "crossbar", x: 220, y: 600, w: 360, h: 100 },
      { type: "crossbar", x: 220, y: 0, w: 360, h: 100 },
    ],
  },
  {
    glyph: "J",
    parts: [
      { type: "stem", x: 580, y: 0, w: 120, h: 700 },
      { type: "arch", cx: 400, cy: 180, r: 180, w: 120, startDeg: 180, endDeg: 360 },
    ],
  },
  {
    glyph: "K",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "diagonal", x1: 220, y1: 350, x2: 580, y2: 700, w: 120 },
      { type: "diagonal", x1: 220, y1: 350, x2: 580, y2: 0, w: 120 },
    ],
  },
  {
    glyph: "L",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "crossbar", x: 100, y: 0, w: 500, h: 100 },
    ],
  },
  {
    glyph: "M",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "stem", x: 580, y: 0, w: 120, h: 700 },
      { type: "diagonal", x1: 220, y1: 700, x2: 400, y2: 350, w: 120 },
      { type: "diagonal", x1: 580, y1: 700, x2: 400, y2: 350, w: 120 },
    ],
  },
  {
    glyph: "N",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "stem", x: 580, y: 0, w: 120, h: 700 },
      { type: "diagonal", x1: 220, y1: 700, x2: 580, y2: 0, w: 120 },
    ],
  },
  {
    glyph: "O",
    parts: [
      { type: "oval", cx: 400, cy: 350, rx: 300, ry: 350 },
      { type: "hole", cx: 400, cy: 350, rx: 180, ry: 230 },
    ],
  },
  {
    glyph: "P",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "arch", cx: 220, cy: 530, r: 170, w: 120 },
    ],
  },
  {
    glyph: "Q",
    parts: [
      { type: "oval", cx: 400, cy: 350, rx: 300, ry: 350 },
      { type: "hole", cx: 400, cy: 350, rx: 180, ry: 230 },
      { type: "diagonal", x1: 480, y1: 200, x2: 650, y2: 0, w: 100 },
    ],
  },
  {
    glyph: "R",
    parts: [
      { type: "stem", x: 100, y: 0, w: 120, h: 700 },
      { type: "arch", cx: 220, cy: 530, r: 170, w: 120 },
      { type: "diagonal", x1: 300, y1: 350, x2: 620, y2: 0, w: 120 },
    ],
  },
  {
    glyph: "S",
    parts: [
      { type: "arch", cx: 450, cy: 530, r: 170, w: 120, startDeg: 0, endDeg: 180 },
      { type: "arch", cx: 350, cy: 170, r: 170, w: 120, startDeg: 180, endDeg: 360 },
    ],
  },
  {
    glyph: "T",
    parts: [
      { type: "crossbar", x: 100, y: 600, w: 600, h: 100 },
      { type: "stem", x: 340, y: 0, w: 120, h: 600 },
    ],
  },
  {
    glyph: "U",
    parts: [
      { type: "stem", x: 100, y: 200, w: 120, h: 500 },
      { type: "stem", x: 580, y: 200, w: 120, h: 500 },
      { type: "arch", cx: 400, cy: 240, r: 240, w: 120, startDeg: 180, endDeg: 360 },
    ],
  },
  {
    glyph: "V",
    parts: [
      { type: "diagonal", x1: 170, y1: 700, x2: 400, y2: 0, w: 120 },
      { type: "diagonal", x1: 630, y1: 700, x2: 400, y2: 0, w: 120 },
    ],
  },
  {
    glyph: "W",
    parts: [
      { type: "diagonal", x1: 100, y1: 700, x2: 250, y2: 0, w: 120 },
      { type: "diagonal", x1: 250, y1: 0, x2: 400, y2: 350, w: 120 },
      { type: "diagonal", x1: 400, y1: 350, x2: 550, y2: 0, w: 120 },
      { type: "diagonal", x1: 550, y1: 0, x2: 700, y2: 700, w: 120 },
    ],
  },
  {
    glyph: "X",
    parts: [
      { type: "diagonal", x1: 170, y1: 0, x2: 630, y2: 700, w: 120 },
      { type: "diagonal", x1: 630, y1: 0, x2: 170, y2: 700, w: 120 },
    ],
  },
  {
    glyph: "Y",
    parts: [
      { type: "diagonal", x1: 170, y1: 700, x2: 400, y2: 350, w: 120 },
      { type: "diagonal", x1: 630, y1: 700, x2: 400, y2: 350, w: 120 },
      { type: "stem", x: 340, y: 0, w: 120, h: 350 },
    ],
  },
  {
    glyph: "Z",
    parts: [
      { type: "crossbar", x: 100, y: 600, w: 600, h: 100 },
      { type: "diagonal", x1: 580, y1: 600, x2: 220, y2: 0, w: 120 },
      { type: "crossbar", x: 100, y: 0, w: 600, h: 100 },
    ],
  },
  {
    glyph: "0",
    parts: [
      { type: "oval", cx: 400, cy: 350, rx: 280, ry: 350 },
      { type: "hole", cx: 400, cy: 350, rx: 160, ry: 230 },
    ],
  },
  {
    glyph: "1",
    parts: [
      { type: "stem", x: 460, y: 0, w: 120, h: 700 },
      { type: "diagonal", x1: 220, y1: 500, x2: 460, y2: 700, w: 100 },
      { type: "crossbar", x: 340, y: 0, w: 360, h: 100 },
    ],
  },
  {
    glyph: "2",
    parts: [
      { type: "arch", cx: 400, cy: 530, r: 180, w: 120, startDeg: 0, endDeg: 180 },
      { type: "diagonal", x1: 580, y1: 530, x2: 180, y2: 0, w: 120 },
      { type: "crossbar", x: 100, y: 0, w: 500, h: 100 },
    ],
  },
  {
    glyph: "3",
    parts: [
      { type: "arch", cx: 220, cy: 530, r: 170, w: 120 },
      { type: "arch", cx: 220, cy: 170, r: 170, w: 120 },
    ],
  },
  {
    glyph: "4",
    parts: [
      { type: "diagonal", x1: 480, y1: 700, x2: 220, y2: 200, w: 120 },
      { type: "stem", x: 480, y: 0, w: 120, h: 700 },
      { type: "crossbar", x: 220, y: 250, w: 400, h: 100 },
    ],
  },
  {
    glyph: "5",
    parts: [
      { type: "crossbar", x: 100, y: 600, w: 500, h: 100 },
      { type: "stem", x: 100, y: 350, w: 120, h: 250 },
      { type: "stem", x: 100, y: 175, w: 120, h: 175 },
      { type: "arch", cx: 350, cy: 175, r: 175, w: 120, startDeg: 180, endDeg: 360 },
    ],
  },
  {
    glyph: "6",
    parts: [
      { type: "oval", cx: 400, cy: 200, rx: 200, ry: 200 },
      { type: "hole", cx: 400, cy: 200, rx: 100, ry: 100 },
      { type: "diagonal", x1: 220, y1: 700, x2: 200, y2: 250, w: 110 },
    ],
  },
  {
    glyph: "7",
    parts: [
      { type: "crossbar", x: 100, y: 600, w: 600, h: 100 },
      { type: "diagonal", x1: 580, y1: 600, x2: 300, y2: 0, w: 120 },
    ],
  },
  {
    glyph: "8",
    parts: [
      { type: "oval", cx: 400, cy: 530, rx: 200, ry: 170 },
      { type: "hole", cx: 400, cy: 530, rx: 100, ry: 80 },
      { type: "oval", cx: 400, cy: 170, rx: 220, ry: 170 },
      { type: "hole", cx: 400, cy: 170, rx: 110, ry: 80 },
    ],
  },
  {
    glyph: "9",
    parts: [
      { type: "oval", cx: 400, cy: 500, rx: 200, ry: 200 },
      { type: "hole", cx: 400, cy: 500, rx: 100, ry: 100 },
      { type: "diagonal", x1: 580, y1: 500, x2: 540, y2: 0, w: 110 },
    ],
  },
];

/** Look up a skeleton by glyph name. */
export function skeletonFor(glyph: string): CanonicalSkeleton | undefined {
  return CANONICAL_SKELETONS.find((s) => s.glyph === glyph);
}
