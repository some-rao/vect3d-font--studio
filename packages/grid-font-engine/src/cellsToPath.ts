import type { GlyphPath, GridCell, GridStyleDNA } from "@vect3d/shared";
import { SNAP_TOL, polysToGlyphPath, unionPolys } from "@vect3d/geometry-engine";
import type { Poly } from "@vect3d/geometry-engine";
import { cellsToPolys } from "./cells";
import { dnaFingerprint } from "./rng";

/**
 * Cells + DNA -> GlyphPath (PLAN.md §3, `cellsToPath`).
 * - boolean mode: stamp polygons are unioned, then islands closer than the
 *   snap tolerance (PLAN.md §6.6) are bridged, so nearby cells fuse into
 *   one outline while holes stay holes.
 * - discrete mode: each cell keeps its own subPath (islands allowed).
 *
 * The cells already live in the 1000 UPEM box (the lattice spans [0,1000]),
 * so this does NOT call normalizeTo1000: that function rescales the
 * bounding box to 1000, which would stretch narrow glyphs (e.g. "I") to
 * full width. Coordinates are only rounded.
 */

// Per-glyph cache (PLAN.md §6.1): keyed by the cells array object, then DNA.
const outlineCache = new WeakMap<GridCell[], Map<string, GlyphPath>>();

/** Closest vertex pair between two polygons (distance + the two points). */
function closestPair(a: Poly, b: Poly): { d: number; p1: [number, number]; p2: [number, number] } {
  let best = { d: Infinity, p1: a[0] as [number, number], p2: b[0] as [number, number] };
  for (const [x1, y1] of a) {
    for (const [x2, y2] of b) {
      const d = Math.hypot(x2 - x1, y2 - y1);
      if (d < best.d) best = { d, p1: [x1, y1], p2: [x2, y2] };
    }
  }
  return best;
}

/**
 * A small rectangle bridging the segment p1-p2 (half-width 1.5 UPEM),
 * extended 1 UPEM past each end so it overlaps both islands' interiors
 * instead of merely touching their boundary points.
 */
function bridgePolygon(p1: [number, number], p2: [number, number]): Poly {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) {
    return [
      [x1 - 1.5, y1 - 1.5],
      [x1 + 1.5, y1 - 1.5],
      [x1 + 1.5, y1 + 1.5],
      [x1 - 1.5, y1 + 1.5],
    ];
  }
  const ux = dx / len;
  const uy = dy / len;
  const ax = x1 - ux;
  const ay = y1 - uy;
  const bx = x2 + ux;
  const by = y2 + uy;
  const px = -uy * 1.5;
  const py = ux * 1.5;
  return [
    [ax + px, ay + py],
    [bx + px, by + py],
    [bx - px, by - py],
    [ax - px, ay - py],
  ];
}

/**
 * Boolean union with gap bridging. Inflating the whole set (the
 * grow-union-shrink snap in geometry-engine) fragments ragged rings — the
 * grow step creates self-intersections at concave corners — so this
 * plain-unions first and only bridges island pairs closer than SNAP_TOL.
 * A hole stays a hole because it is far from the outer boundary.
 */
function unionWithBridging(polys: Poly[]): Poly[] {
  let islands = unionPolys(polys);
  for (let iter = 0; iter < islands.length + 1 && islands.length > 1; iter++) {
    let best: { d: number; p1: [number, number]; p2: [number, number] } | null = null;
    for (let i = 0; i < islands.length; i++) {
      for (let j = i + 1; j < islands.length; j++) {
        const { d, p1, p2 } = closestPair(islands[i], islands[j]);
        if (d < SNAP_TOL && (!best || d < best.d)) best = { d, p1, p2 };
      }
    }
    if (!best) break;
    islands = unionPolys([...islands, bridgePolygon(best.p1, best.p2)]);
  }
  return islands;
}

/** Convert a propagated cell set to a GlyphPath in the 1000 box. */
export function cellsToPath(glyph: string, cells: GridCell[], dna: GridStyleDNA): GlyphPath {
  const fingerprint = dnaFingerprint(dna);
  const byDna = outlineCache.get(cells);
  if (byDna) {
    const cached = byDna.get(fingerprint);
    if (cached) return cached;
  }

  const polys = cellsToPolys(cells, dna);
  // In discrete mode the raw stamp polygons are kept as separate subPaths
  // (islands allowed); a union would fuse touching cells.
  const outline =
    dna.mergeMode === "boolean"
      ? unionWithBridging(polys)
      : polys.map((poly) => poly.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]));
  const path = polysToGlyphPath(outline, glyph);

  const next = byDna ?? new Map<string, GlyphPath>();
  next.set(fingerprint, path);
  outlineCache.set(cells, next);
  return path;
}
