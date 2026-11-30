import {
  EndType,
  FillRule,
  JoinType,
  areaD,
  differenceD,
  inflatePathsD,
  intersectD,
  unionD,
} from "clipper2-ts";
import type { PathD } from "clipper2-ts";
import type { GlyphPath, GlyphPathCommand } from "@vect3d/shared";
import { glyphPathToPolygons } from "./normalize";

/** Snap tolerance in UPEM — shapes this close merge (PLAN.md §6.6). */
export const SNAP_TOL = 5;

/** A polygon as an array of [x, y] points. */
export type Poly = number[][];

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function toClipperPath(poly: Poly): PathD {
  return poly.map(([x, y]) => ({ x, y }));
}

export function fromClipperPath(path: PathD): Poly {
  return path.map((p) => [round3(p.x), round3(p.y)]);
}

/** Absolute area of a polygon. */
export function polyArea(poly: Poly): number {
  return Math.abs(areaD(toClipperPath(poly)));
}

/** Boolean union of polygons (holes preserved as separate paths). */
export function unionPolys(polys: Poly[]): Poly[] {
  if (polys.length === 0) return [];
  const result = unionD(
    polys.map(toClipperPath),
    FillRule.NonZero,
  );
  return result.map(fromClipperPath).filter((p) => p.length >= 3);
}

export function intersectPolys(a: Poly[], b: Poly[]): Poly[] {
  if (a.length === 0 || b.length === 0) return [];
  const result = intersectD(a.map(toClipperPath), b.map(toClipperPath), FillRule.NonZero);
  return result.map(fromClipperPath).filter((p) => p.length >= 3);
}

export function differencePolys(a: Poly[], b: Poly[]): Poly[] {
  if (a.length === 0) return [];
  if (b.length === 0) return a;
  const result = differenceD(a.map(toClipperPath), b.map(toClipperPath), FillRule.NonZero);
  return result.map(fromClipperPath).filter((p) => p.length >= 3);
}

/** Offset polygons by `delta` (positive = outward) with round joins. */
export function inflatePolys(polys: Poly[], delta: number): Poly[] {
  if (polys.length === 0) return [];
  const result = inflatePathsD(
    polys.map(toClipperPath),
    delta,
    JoinType.Round,
    EndType.Polygon,
  );
  return result.map(fromClipperPath).filter((p) => p.length >= 3);
}

/**
 * Union with snap tolerance: grow, union, shrink back.
 * Two shapes whose gap is under SNAP_TOL merge; wider gaps stay separate.
 *
 * The grow/shrink amount is 0.6 x SNAP_TOL (3 UPEM), not the textbook 0.5x:
 * a 0.5x closing under-bridges curved stamps — two dots 4 UPEM apart stay
 * separate because the round-join waist pinches shut on shrink — while 0.6x
 * merges them and still leaves 7-UPEM gaps (dots and squares) separate.
 * Verified against all four gate cases (dots 4->1, dots 7->2, squares 4->1,
 * squares 7->2); 0.75x would wrongly merge squares 7 apart.
 */
export function unionWithSnap(polys: Poly[], snap = SNAP_TOL): Poly[] {
  const delta = snap * 0.6;
  const grown = inflatePolys(polys, delta);
  const merged = unionPolys(grown);
  const shrunk = inflatePolys(merged, -delta);
  return shrunk.length > 0 ? shrunk : merged;
}

function polyToCommands(poly: Poly): GlyphPathCommand[] {
  const pts = [...poly];
  if (pts.length > 1) {
    const f = pts[0];
    const l = pts[pts.length - 1];
    if (Math.abs(f[0] - l[0]) < 1e-6 && Math.abs(f[1] - l[1]) < 1e-6) pts.pop();
  }
  const cmds: GlyphPathCommand[] = [{ type: "M", x: pts[0][0], y: pts[0][1] }];
  for (let i = 1; i < pts.length; i++) {
    cmds.push({ type: "L", x: pts[i][0], y: pts[i][1] });
  }
  cmds.push({ type: "Z" });
  return cmds;
}

/** Polygons back to a GlyphPath (one subPath per polygon). */
export function polysToGlyphPath(polys: Poly[], glyph: string): GlyphPath {
  return {
    glyph,
    upem: 1000,
    subPaths: polys.map((poly) => ({ commands: polyToCommands(poly) })),
  };
}

/** Union all subPaths of a glyph into islands (holes kept as subPaths). */
export function flattenPaths(path: GlyphPath): GlyphPath {
  const polys = glyphPathToPolygons(path);
  const merged = unionPolys(polys);
  return polysToGlyphPath(merged, path.glyph);
}
