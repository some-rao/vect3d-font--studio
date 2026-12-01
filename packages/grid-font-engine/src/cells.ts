import type { GridCell, GridStyleDNA } from "@vect3d/shared";
import { SNAP_TOL, unionWithSnap } from "@vect3d/geometry-engine";
import type { Poly } from "@vect3d/geometry-engine";
import { cellPolygon, cellSizeUPEM } from "./grids";

/**
 * Cell stamping and boolean merging (PLAN.md §3).
 * - stampDiscrete: merge mode identity (islands allowed), canonicalized.
 * - mergeBoolean: rasterize stamps to polygons, union with the snap
 *   tolerance (PLAN.md §6.6), then re-rasterize onto the lattice.
 * - cellsToPolys: the stamp polygons used by both paths.
 */

/** Stamp polygons (UPEM) for a cell set under the DNA's topology. */
export function cellsToPolys(cells: GridCell[], dna: GridStyleDNA): Poly[] {
  const polys: Poly[] = [];
  for (const cell of cells) {
    if (!cell.active) continue;
    const poly = cellPolygon(cell, dna);
    if (poly.length >= 3) polys.push(poly);
  }
  return polys;
}

/** Discrete merge mode: canonicalize (dedupe + sort), islands allowed. */
export function stampDiscrete(cells: GridCell[], _dna: GridStyleDNA): GridCell[] {
  return dedupeCells(cells);
}

/** Winding number of a point against one polygon (nonzero rule). */
function windingNumber(x: number, y: number, poly: Poly): number {
  let wn = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    if (y1 <= y) {
      if (y2 > y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) > 0) wn += 1;
    } else {
      if (y2 <= y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) < 0) wn -= 1;
    }
  }
  return wn;
}

/**
 * True when a point is inside the union of polygons. Holes are respected:
 * a hole contour winds the opposite way, so the summed winding number at a
 * point inside a hole is 0.
 */
export function pointInPolys(x: number, y: number, polys: Poly[]): boolean {
  let wn = 0;
  for (const poly of polys) wn += windingNumber(x, y, poly);
  return wn !== 0;
}

/**
 * True when re-rasterizing the union cannot change the cell set.
 *
 * For square and dot stamps, each cell's polygon lies inside that cell's own
 * lattice square. The snap tolerance inflates each stamp by 0.6 x SNAP_TOL
 * (3 UPEM) and the closing operation is extensive, so no stamp can reach the
 * centre of a *different* cell as long as the cell size exceeds
 * `2 x 0.6 x SNAP_TOL` (6 UPEM). Every active cell's own centre therefore
 * stays covered and no inactive cell's centre becomes covered — the union
 * round-trip is the identity, and the expensive polygon union can be skipped.
 *
 * The guard below is deliberately conservative at `2 x SNAP_TOL` (10 UPEM),
 * which still admits every UI resolution (32 is the smallest, at 31.25 UPEM,
 * and the unit tests cover down to resolution 10).
 *
 * Triangle stamps only occupy half of their square, so their union genuinely
 * changes which cell centres are covered; they keep the union path.
 */
function mergeIsIdentity(dna: GridStyleDNA): boolean {
  return dna.topology !== "triangle" && cellSizeUPEM(dna.resolution) > 2 * SNAP_TOL;
}

/**
 * Boolean merge mode: union the stamp polygons (snap tolerance merges
 * shapes closer than SNAP_TOL), then re-rasterize onto the lattice by
 * testing each cell center against the union. The result is a canonical
 * cell set whose outline is the merged shape.
 */
export function mergeBoolean(cells: GridCell[], dna: GridStyleDNA): GridCell[] {
  const deduped = dedupeCells(cells);
  if (deduped.length === 0) return [];
  if (mergeIsIdentity(dna)) return deduped;
  const polys = cellsToPolys(deduped, dna);
  if (polys.length === 0) return [];
  const merged = unionWithSnap(polys);
  if (merged.length === 0) return deduped;

  // Bounding box of the union, in cell coordinates.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of merged) {
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const cs = cellSizeUPEM(dna.resolution);
  const x0 = Math.max(0, Math.floor(minX / cs));
  const y0 = Math.max(0, Math.floor(minY / cs));
  const x1 = Math.min(dna.resolution - 1, Math.ceil(maxX / cs) - 1);
  const y1 = Math.min(dna.resolution - 1, Math.ceil(maxY / cs) - 1);

  const out: GridCell[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cx = (x + 0.5) * cs;
      const cy = (y + 0.5) * cs;
      if (pointInPolys(cx, cy, merged)) out.push({ x, y, active: true });
    }
  }
  return out;
}

/** Deduplicate cells by (x, y), sorted by y then x. */
export function dedupeCells(cells: GridCell[]): GridCell[] {
  const seen = new Set<string>();
  const out: GridCell[] = [];
  for (const cell of cells) {
    if (!cell.active) continue;
    const key = `${cell.x},${cell.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ x: cell.x, y: cell.y, active: true });
  }
  out.sort((a, b) => a.y - b.y || a.x - b.x);
  return out;
}

/**
 * Fill diagonal gaps so the set is 4-connected. Two cells touching only at
 * a corner point make the boolean union pinch: the outline becomes one
 * self-touching polygon instead of an outer contour plus its holes. Filling
 * one orthogonal cell between each diagonal-only pair keeps the wall
 * edge-connected (the fill runs before hole removal, so a filled cell that
 * lands inside a hole is still removed by the hole filter).
 */
export function enforce4Connectivity(cells: GridCell[], resolution: number): GridCell[] {
  const set = new Set(cells.map((c) => `${c.x},${c.y}`));
  const out = [...cells];
  let changed = true;
  while (changed) {
    changed = false;
    for (const cell of [...out]) {
      const diagonals: Array<[[number, number], [number, number]]> = [
        [
          [cell.x + 1, cell.y],
          [cell.x, cell.y + 1],
        ],
        [
          [cell.x + 1, cell.y],
          [cell.x, cell.y - 1],
        ],
        [
          [cell.x - 1, cell.y],
          [cell.x, cell.y + 1],
        ],
        [
          [cell.x - 1, cell.y],
          [cell.x, cell.y - 1],
        ],
      ];
      const diagCells: Array<[number, number]> = [
        [cell.x + 1, cell.y + 1],
        [cell.x + 1, cell.y - 1],
        [cell.x - 1, cell.y + 1],
        [cell.x - 1, cell.y - 1],
      ];
      for (let k = 0; k < 4; k++) {
        const [dx, dy] = diagCells[k];
        if (!set.has(`${dx},${dy}`)) continue;
        const [o1, o2] = diagonals[k];
        if (set.has(`${o1[0]},${o1[1]}`) || set.has(`${o2[0]},${o2[1]}`)) continue;
        const [ax, ay] = o1;
        if (ax < 0 || ay < 0 || ax >= resolution || ay >= resolution) continue;
        set.add(`${ax},${ay}`);
        out.push({ x: ax, y: ay, active: true });
        changed = true;
      }
    }
  }
  return dedupeCells(out);
}
