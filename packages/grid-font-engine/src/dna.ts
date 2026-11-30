import type { GlyphPath, GridStyleDNA } from "@vect3d/shared";
import { glyphPathToPolygons } from "@vect3d/geometry-engine";

/**
 * Style DNA extraction from seed glyphs H + O (PLAN.md §4.1).
 * Pure geometry — no unseeded randomness, fully deterministic.
 *
 * Measurements are taken in UPEM first; resolution is derived from the
 * stem geometry, then UPEM measurements are converted to cells
 * (cellSize = 1000 / resolution).
 *
 * Interpretation notes (the spec's formulas are loose here):
 * - "resolution = stemsSpacing x 5": stemsSpacing is read in units of stem
 *   thickness (center distance / stem thickness), so resolution lands in a
 *   usable range; clamped to [8, 64].
 * - "cellGap = min horizontal gap between stem bounding boxes": for
 *   separate-contour seeds the crossbar overlaps the stems, so the minimum
 *   gap is 0 (no gap); clamped to [0, 0.5] cells.
 * - Stems are found two ways: tall-narrow contours (multi-contour seeds,
 *   e.g. grid-built H) or vertical-edge pairs on the largest contour
 *   (single-contour font outlines, e.g. a real H from opentype.js).
 */

interface BBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function bboxOf(poly: number[][]): BBox {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of poly) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

function bboxArea(b: BBox): number {
  return Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

interface StemMeasurement {
  /** Stem thickness in UPEM. */
  thickness: number;
  /** Stem center x in UPEM. */
  centerX: number;
  /** Stem bbox. */
  bbox: BBox;
}

/** Tall-narrow contours are stems; returns them sorted by x. */
function stemsFromContours(polys: number[][][], glyphBox: BBox): StemMeasurement[] {
  const glyphH = glyphBox.y1 - glyphBox.y0;
  const glyphW = glyphBox.x1 - glyphBox.x0;
  const stems: StemMeasurement[] = [];
  for (const poly of polys) {
    const b = bboxOf(poly);
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    if (h > 0.6 * glyphH && w > 0 && w < 0.3 * glyphW) {
      stems.push({ thickness: w, centerX: (b.x0 + b.x1) / 2, bbox: b });
    }
  }
  return stems.sort((a, b) => a.centerX - b.centerX);
}

/**
 * Fallback for a single-contour H: vertical edges come in pairs (left/right
 * edge of each stem). Edges on the same x are merged first (a real H outline
 * splits a stem's inner edge into two segments around the crossbar), then
 * x-groups are paired by total y-overlap.
 */
function stemsFromEdges(poly: number[][], glyphBox: BBox): StemMeasurement[] {
  const glyphH = glyphBox.y1 - glyphBox.y0;
  const glyphW = glyphBox.x1 - glyphBox.x0;
  // Group vertical edge segments by x, merging their y-intervals.
  const byX = new Map<number, Array<[number, number]>>();
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    if (Math.abs(x2 - x1) < 1e-6 && Math.abs(y2 - y1) > 0.1 * glyphH) {
      const list = byX.get(x1) ?? [];
      list.push([Math.min(y1, y2), Math.max(y1, y2)]);
      byX.set(x1, list);
    }
  }
  const groups = [...byX.entries()]
    .map(([x, intervals]) => ({ x, intervals }))
    .sort((a, b) => a.x - b.x);

  const overlapOf = (a: Array<[number, number]>, b: Array<[number, number]>): number => {
    let total = 0;
    for (const [a0, a1] of a) {
      for (const [b0, b1] of b) {
        total += Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
      }
    }
    return total;
  };
  const coverageOf = (intervals: Array<[number, number]>): [number, number] => {
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [a, b] of intervals) {
      if (a < y0) y0 = a;
      if (b > y1) y1 = b;
    }
    return [y0, y1];
  };

  const stems: StemMeasurement[] = [];
  const used = new Set<number>();
  for (let i = 0; i < groups.length; i++) {
    if (used.has(i)) continue;
    for (let j = i + 1; j < groups.length; j++) {
      if (used.has(j)) continue;
      const a = groups[i];
      const b = groups[j];
      const thickness = b.x - a.x;
      const overlap = overlapOf(a.intervals, b.intervals);
      if (thickness > 0 && thickness < 0.3 * glyphW && overlap > 0.5 * glyphH) {
        const [ay0, ay1] = coverageOf(a.intervals);
        const [by0, by1] = coverageOf(b.intervals);
        stems.push({
          thickness,
          centerX: (a.x + b.x) / 2,
          bbox: { x0: a.x, y0: Math.max(ay0, by0), x1: b.x, y1: Math.min(ay1, by1) },
        });
        used.add(i);
        used.add(j);
        break;
      }
    }
  }
  return stems.sort((a, b) => a.centerX - b.centerX);
}

interface CrossbarMeasurement {
  height: number;
  bbox: BBox;
}

/** Wide-short contours in the middle band are crossbars. */
function crossbarFromContours(polys: number[][][], glyphBox: BBox): CrossbarMeasurement | null {
  const glyphH = glyphBox.y1 - glyphBox.y0;
  const glyphW = glyphBox.x1 - glyphBox.x0;
  const mid0 = glyphBox.y0 + 0.25 * glyphH;
  const mid1 = glyphBox.y0 + 0.75 * glyphH;
  let best: CrossbarMeasurement | null = null;
  for (const poly of polys) {
    const b = bboxOf(poly);
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    const cy = (b.y0 + b.y1) / 2;
    if (w > 0.4 * glyphW && h > 0 && h < 0.25 * glyphH && cy >= mid0 && cy <= mid1) {
      if (!best || w > best.bbox.x1 - best.bbox.x0) best = { height: h, bbox: b };
    }
  }
  return best;
}

/** Fallback: horizontal edge pairs in the middle band. */
function crossbarFromEdges(poly: number[][], glyphBox: BBox): CrossbarMeasurement | null {
  const glyphH = glyphBox.y1 - glyphBox.y0;
  const glyphW = glyphBox.x1 - glyphBox.x0;
  const mid0 = glyphBox.y0 + 0.25 * glyphH;
  const mid1 = glyphBox.y0 + 0.75 * glyphH;
  const edges: Array<{ y: number; x0: number; x1: number }> = [];
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    if (Math.abs(y2 - y1) < 1e-6 && Math.abs(x2 - x1) > 0.3 * glyphW) {
      const cy = y1;
      if (cy >= mid0 && cy <= mid1) {
        edges.push({ y: cy, x0: Math.min(x1, x2), x1: Math.max(x1, x2) });
      }
    }
  }
  edges.sort((a, b) => a.y - b.y);
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i];
      const b = edges[j];
      const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      if (overlap > 0.3 * glyphW) {
        return {
          height: Math.abs(b.y - a.y),
          bbox: { x0: Math.max(a.x0, b.x0), y0: a.y, x1: Math.min(a.x1, b.x1), y1: b.y },
        };
      }
    }
  }
  return null;
}

/** The largest polygon by bbox area. */
function largestPoly(polys: number[][][]): number[][] {
  let best = polys[0];
  for (const poly of polys) {
    if (bboxArea(bboxOf(poly)) > bboxArea(bboxOf(best))) best = poly;
  }
  return best;
}

function hasRoundedCaps(path: GlyphPath): boolean {
  return path.subPaths.some((sp) => sp.commands.some((c) => c.type === "C" || c.type === "Q"));
}

/** Extract the style DNA from H + O seed glyphs (normalized 1000-box GlyphPaths). */
export function extractDNA(seeds: GlyphPath[]): GridStyleDNA {
  const h = seeds.find((s) => s.glyph === "H");
  const o = seeds.find((s) => s.glyph === "O");
  if (!h) throw new Error("extractDNA: missing H seed glyph");
  if (!o) throw new Error("extractDNA: missing O seed glyph");

  const hPolys = glyphPathToPolygons(h);
  if (hPolys.length === 0) throw new Error("extractDNA: H seed has no outline");
  const oPolys = glyphPathToPolygons(o);
  if (oPolys.length === 0) throw new Error("extractDNA: O seed has no outline");
  const hBox = hPolys.map(bboxOf).reduce((acc, b) => ({
    x0: Math.min(acc.x0, b.x0),
    y0: Math.min(acc.y0, b.y0),
    x1: Math.max(acc.x1, b.x1),
    y1: Math.max(acc.y1, b.y1),
  }));

  let stems = stemsFromContours(hPolys, hBox);
  if (stems.length < 2) {
    stems = stemsFromEdges(largestPoly(hPolys), hBox);
  }
  if (stems.length < 2) throw new Error("extractDNA: could not find two stems in H seed");

  const stemThicknessUPEM = median(stems.map((s) => s.thickness));
  const stemCenterDistance = stems[stems.length - 1].centerX - stems[0].centerX;

  let crossbar = crossbarFromContours(hPolys, hBox);
  if (!crossbar) {
    crossbar = crossbarFromEdges(largestPoly(hPolys), hBox);
  }
  const crossbarHeightUPEM = crossbar ? crossbar.height : stemThicknessUPEM;

  // mergeMode: "boolean" when the crossbar touches both stems (one connected shape).
  let mergeMode: GridStyleDNA["mergeMode"] = "discrete";
  if (crossbar) {
    const touchesLeft = crossbar.bbox.x0 <= stems[0].bbox.x1 && crossbar.bbox.x1 >= stems[0].bbox.x0;
    const touchesRight =
      crossbar.bbox.x0 <= stems[stems.length - 1].bbox.x1 &&
      crossbar.bbox.x1 >= stems[stems.length - 1].bbox.x0;
    if (touchesLeft && touchesRight) mergeMode = "boolean";
  }

  // cellGap: minimum horizontal gap between any two H contours that overlap
  // vertically (in cells, clamped to [0, 0.5]). For a connected H the
  // crossbar overlaps the stems, so this is 0 (no gap).
  const hBoxes = hPolys.map(bboxOf);
  let cellGapUPEM = Infinity;
  for (let i = 0; i < hBoxes.length; i++) {
    for (let j = i + 1; j < hBoxes.length; j++) {
      const a = hBoxes[i];
      const b = hBoxes[j];
      const verticalOverlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (verticalOverlap <= 0) continue;
      const gap = Math.max(b.x0 - a.x1, a.x0 - b.x1);
      if (gap < cellGapUPEM) cellGapUPEM = gap;
    }
  }
  if (!Number.isFinite(cellGapUPEM)) cellGapUPEM = 0;

  // resolution: stemsSpacing (in units of stem thickness) x 5, clamped [8, 64].
  const spacingRatio = stemThicknessUPEM > 0 ? stemCenterDistance / stemThicknessUPEM : 4;
  const resolution = Math.min(64, Math.max(8, Math.round(spacingRatio * 5)));
  const cellSize = 1000 / resolution;

  const cellGap = Math.min(0.5, Math.max(0, cellGapUPEM / cellSize));
  const cornerRadius = hasRoundedCaps(h)
    ? Math.min(1, Math.max(0, stemThicknessUPEM / 2 / cellSize))
    : 0;

  return {
    topology: "square",
    resolution,
    cellGap,
    cornerRadius,
    mergeMode,
    stemThickness: stemThicknessUPEM / cellSize,
    crossbarHeight: crossbarHeightUPEM / cellSize,
    outerBevel: cellGap,
    diagonalSteps: 0,
    seeds: ["H", "O"],
  };
}
