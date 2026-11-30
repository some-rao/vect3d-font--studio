import type { GlyphWall } from "@vect3d/shared";

/** Floor for wall lighting — walls facing away from the light never go darker. */
export const AMBIENT_LIGHT = 0.6;

/** Shoelace signed area (y-up coords): > 0 means counter-clockwise. */
export function polygonSignedArea(poly: number[][]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/**
 * Unit outward normal for an edge a→b. `outerCcw` is the OUTER contour's
 * winding (true = CCW in y-up coords). With the standard font convention —
 * outer and holes wound opposite — the same rotation is outward for every
 * wall: outer walls point away from the glyph, hole walls point into the
 * hole. So the rotation is (dy, -dx) when the outer contour is CCW, and
 * (-dy, dx) when it is CW.
 */
export function outwardNormalForEdge(
  a: [number, number],
  b: [number, number],
  outerCcw: boolean,
): { x: number; y: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return { x: 0, y: 0 };
  const nx = outerCcw ? dy / len : -dy / len;
  const ny = outerCcw ? -dx / len : dx / len;
  return { x: nx, y: ny };
}

/**
 * Diffuse light intensity for a wall normal, from a light at the given
 * azimuth (in the glyph plane) and elevation (above the plane). Range is
 * [AMBIENT_LIGHT, 1]. No NaN: zero-length normals return ambient.
 */
export function wallLightIntensity(
  normal: { x: number; y: number },
  azimuthDeg: number,
  elevationDeg: number,
): number {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  const lx = Math.cos(az) * Math.cos(el);
  const ly = Math.sin(az) * Math.cos(el);
  const diffuse = Math.max(0, normal.x * lx + normal.y * ly);
  const intensity = AMBIENT_LIGHT + (1 - AMBIENT_LIGHT) * diffuse;
  return Math.min(1, Math.max(AMBIENT_LIGHT, intensity));
}

export function lightDirection(
  azimuthDeg: number,
  elevationDeg: number,
): { x: number; y: number; z: number } {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  return {
    x: Math.cos(az) * Math.cos(el),
    y: Math.sin(az) * Math.cos(el),
    z: Math.sin(el),
  };
}

/**
 * One normal per wall vertex (4 per wall, identical within a wall), matching
 * the Glyph3D contract. `outerCcw` is the outer contour's winding — see
 * outwardNormalForEdge.
 */
export function wallNormalsForWalls(
  walls: GlyphWall[],
  outerCcw: boolean,
): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (const wall of walls) {
    const [a, b] = wall.poly;
    const n = outwardNormalForEdge([a[0], a[1]], [b[0], b[1]], outerCcw);
    for (let v = 0; v < wall.poly.length; v++) out.push({ ...n });
  }
  return out;
}
