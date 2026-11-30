import { Bezier } from "bezier-js";
import type { Glyph3D, GlyphPath, GlyphSubPath, GlyphWall } from "@vect3d/shared";
import { polygonSignedArea, wallNormalsForWalls } from "./normals";
import { inflatePolys } from "./merge";

export interface ExtrudeOptions {
  /** Wall depth in UPEM. */
  depth: number;
  /** Inward bevel amount in UPEM (0 = no bevel). */
  bevelDepth: number;
  /** 0..1: top-face shrink toward its centroid. */
  taper: number;
  /** Extrusion direction in y-up degrees (default 135 = up-left). */
  directionDeg?: number;
}

// Walls are cached per outline object + options. A WeakMap keyed by the
// GlyphPath object (not the glyph name — two different glyphs can share a
// name) keeps the cache exact and lets entries die with the outline.
let wallCache = new WeakMap<GlyphPath, Map<string, GlyphWall[]>>();

export function clearExtrudeCache(): void {
  wallCache = new WeakMap<GlyphPath, Map<string, GlyphWall[]>>();
}

function centroid(poly: number[][]): [number, number] {
  // Exclude a duplicated closing point from the average.
  const pts = poly.length > 1 && poly[0][0] === poly[poly.length - 1][0] && poly[0][1] === poly[poly.length - 1][1]
    ? poly.slice(0, -1)
    : poly;
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  return [sx / pts.length, sy / pts.length];
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}

/**
 * t values where a Bezier curve's tangent is parallel to `dir` — the
 * silhouette points for extrusion in that direction. Found by sampling the
 * derivative's cross product with `dir` and bisecting sign changes.
 * Returned t values are interior (0, 1) and sorted.
 */
export function silhouetteSplitPoints(curve: Bezier, dir: [number, number], samples = 32): number[] {
  const len = Math.hypot(dir[0], dir[1]) || 1;
  const nx = dir[0] / len;
  const ny = dir[1] / len;
  const f = (t: number): number => {
    const d = curve.derivative(t);
    return cross(d.x, d.y, nx, ny);
  };
  const points: number[] = [];
  let prevT = 0;
  let prevF = f(0);
  if (prevF === 0) points.push(0);
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const val = f(t);
    if (val === 0) {
      points.push(t);
    } else if (prevF !== 0 && Math.sign(val) !== Math.sign(prevF)) {
      let lo = prevT;
      let hi = t;
      let flo = prevF;
      for (let j = 0; j < 24; j++) {
        const mid = (lo + hi) / 2;
        const fm = f(mid);
        if (fm === 0) {
          lo = hi = mid;
          break;
        }
        if (Math.sign(fm) === Math.sign(flo)) {
          lo = mid;
          flo = fm;
        } else {
          hi = mid;
        }
      }
      points.push((lo + hi) / 2);
    }
    prevT = t;
    prevF = val;
  }
  return points.filter((t) => t > 1e-6 && t < 1 - 1e-6).sort((a, b) => a - b);
}

function splitCurveAt(curve: Bezier, ts: number[]): Bezier[] {
  if (ts.length === 0) return [curve];
  const pieces: Bezier[] = [];
  let current: Bezier = curve;
  let prevT = 0;
  for (const t of ts) {
    const local = (t - prevT) / (1 - prevT);
    const { left, right } = current.split(local) as { left: Bezier; right: Bezier };
    pieces.push(left);
    current = right;
    prevT = t;
  }
  pieces.push(current);
  return pieces;
}

function flattenSubPathWithSilhouette(
  sub: GlyphSubPath,
  dir: [number, number],
  steps = 12,
): number[][] {
  const pts: number[][] = [];
  let current: [number, number] | null = null;
  for (const cmd of sub.commands) {
    if (cmd.type === "M") {
      pts.push([cmd.x, cmd.y]);
      current = [cmd.x, cmd.y];
    } else if (cmd.type === "L") {
      pts.push([cmd.x, cmd.y]);
      current = [cmd.x, cmd.y];
    } else if (cmd.type === "C" && current) {
      const curve = new Bezier(
        current[0],
        current[1],
        cmd.c1x,
        cmd.c1y,
        cmd.c2x,
        cmd.c2y,
        cmd.x,
        cmd.y,
      );
      for (const piece of splitCurveAt(curve, silhouetteSplitPoints(curve, dir))) {
        const lut = piece.getLUT(steps);
        for (let i = 1; i < lut.length; i++) pts.push([lut[i].x, lut[i].y]);
      }
      current = [cmd.x, cmd.y];
    } else if (cmd.type === "Q" && current) {
      const curve = new Bezier(current[0], current[1], cmd.cx, cmd.cy, cmd.x, cmd.y);
      for (const piece of splitCurveAt(curve, silhouetteSplitPoints(curve, dir))) {
        const lut = piece.getLUT(8);
        for (let i = 1; i < lut.length; i++) pts.push([lut[i].x, lut[i].y]);
      }
      current = [cmd.x, cmd.y];
    }
  }
  return pts;
}

/** Flatten a path to closed polygons, splitting curves at silhouette tangents. */
export function glyphPathToPolygonsWithSilhouette(path: GlyphPath, directionDeg: number): number[][][] {
  const dirRad = (directionDeg * Math.PI) / 180;
  const dir: [number, number] = [Math.cos(dirRad), Math.sin(dirRad)];
  return path.subPaths
    .map((sub) => {
      const pts = flattenSubPathWithSilhouette(sub, dir);
      if (pts.length > 1) {
        const first = pts[0];
        const last = pts[pts.length - 1];
        if (Math.abs(first[0] - last[0]) > 1e-6 || Math.abs(first[1] - last[1]) > 1e-6) {
          pts.push([first[0], first[1]]);
        }
      }
      return pts;
    })
    .filter((p) => p.length >= 3);
}

interface ExtrudeParts {
  bottoms: number[][][];
  tops: number[][][];
  /** Per-contour winding: true = CCW (y-up). */
  ccw: boolean[];
}

function extrudeParts(outline: GlyphPath, options: ExtrudeOptions): ExtrudeParts {
  const directionDeg = options.directionDeg ?? 135;
  let bottoms = glyphPathToPolygonsWithSilhouette(outline, directionDeg);
  if (options.bevelDepth > 0) {
    const beveled = inflatePolys(bottoms, -options.bevelDepth);
    if (beveled.length > 0) bottoms = beveled;
  }
  const ccw = bottoms.map((poly) => polygonSignedArea(poly) > 0);
  const dirRad = (directionDeg * Math.PI) / 180;
  const v: [number, number] = [Math.cos(dirRad) * options.depth, Math.sin(dirRad) * options.depth];
  const shrink = 1 - Math.min(1, Math.max(0, options.taper));
  const tops = bottoms.map((poly) => {
    const c = centroid(poly);
    return poly.map(([x, y]) => [
      c[0] + (x - c[0]) * shrink + v[0],
      c[1] + (y - c[1]) * shrink + v[1],
    ]);
  });
  return { bottoms, tops, ccw };
}

/** Tapered + translated top-face polygons (one per contour). */
export function topFacePolys(outline: GlyphPath, options: ExtrudeOptions): number[][][] {
  return extrudeParts(outline, options).tops;
}

/**
 * One quad wall per outline edge: [a, b, bTop, aTop]. Walls are cached per
 * (glyph, depth, bevel, taper, direction) — deterministic, so the cache key
 * is exact.
 */
export function extrudeWalls(outline: GlyphPath, options: ExtrudeOptions): GlyphWall[] {
  const directionDeg = options.directionDeg ?? 135;
  const key = `${options.depth}|${options.bevelDepth}|${options.taper}|${directionDeg}`;
  let perOutline = wallCache.get(outline);
  if (!perOutline) {
    perOutline = new Map<string, GlyphWall[]>();
    wallCache.set(outline, perOutline);
  }
  const cached = perOutline.get(key);
  if (cached) return cached;
  const { bottoms, tops } = extrudeParts(outline, options);
  const walls: GlyphWall[] = [];
  for (let i = 0; i < bottoms.length; i++) {
    const bottom = bottoms[i];
    const top = tops[i];
    const n = Math.min(bottom.length, top.length);
    for (let j = 0; j < n - 1; j++) {
      const a = bottom[j];
      const b = bottom[j + 1];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue;
      walls.push({ poly: [a, b, top[j + 1], top[j]] });
    }
  }
  perOutline.set(key, walls);
  return walls;
}

/** Full 2.5D view for a glyph: walls + per-vertex outward normals + light. */
export function buildGlyph3D(
  outline: GlyphPath,
  options: ExtrudeOptions,
  azimuthDeg: number,
  elevationDeg: number,
): Glyph3D {
  const walls = extrudeWalls(outline, options);
  const { bottoms, ccw } = extrudeParts(outline, options);
  // The outward rotation is set by the OUTER contour's winding (the largest
  // polygon). Holes are wound opposite, so the same rotation is outward for
  // every wall: outer walls point away from the glyph, hole walls point
  // into the hole.
  let outerIdx = 0;
  let outerArea = -1;
  for (let i = 0; i < bottoms.length; i++) {
    const area = Math.abs(polygonSignedArea(bottoms[i]));
    if (area > outerArea) {
      outerArea = area;
      outerIdx = i;
    }
  }
  const normals = wallNormalsForWalls(walls, ccw[outerIdx] ?? true);
  return { glyph: outline.glyph, outline, walls, normals, lights: { azimuthDeg, elevationDeg } };
}
