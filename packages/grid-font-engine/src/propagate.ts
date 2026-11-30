import type { CanonicalSkeleton, GridCell, GridStyleDNA, SkeletonPart } from "@vect3d/shared";
import { CANONICAL_SKELETONS } from "./skeletons";
import { cellSizeUPEM } from "./grids";
import { dedupeCells, enforce4Connectivity, mergeBoolean, stampDiscrete } from "./cells";
import { dnaFingerprint, rngFromString } from "./rng";

/**
 * Propagation: seeds (DNA) -> A-Z + 0-9 (PLAN.md §4.2).
 * Each skeleton part is rasterized onto the lattice; cells get a
 * deterministic ±1-cell jitter (seeded RNG) for visual interest; the
 * DNA's mergeMode decides whether the result is boolean-merged.
 *
 * Jitter is deliberately modest (20% of cells, one axis, one step) so the
 * glyph stays legible and connected; it is seeded, so the same DNA always
 * produces the same glyphs.
 */

const JITTER_PROBABILITY = 0.2;

/** Distance from a point to a line segment. */
function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function angleInArc(angleDeg: number, startDeg: number, endDeg: number): boolean {
  const norm = (a: number) => ((a % 360) + 360) % 360;
  const a = norm(angleDeg);
  const s = norm(startDeg);
  const e = norm(endDeg);
  if (s <= e) return a >= s && a <= e;
  return a >= s || a <= e;
}

/** All lattice cells whose center satisfies `inside(cx, cy)` within a bbox (cell coords). */
function scanCells(
  dna: GridStyleDNA,
  minCellX: number,
  minCellY: number,
  maxCellX: number,
  maxCellY: number,
  inside: (cx: number, cy: number) => boolean,
): GridCell[] {
  const cs = cellSizeUPEM(dna.resolution);
  const out: GridCell[] = [];
  const x0 = Math.max(0, Math.floor(minCellX));
  const y0 = Math.max(0, Math.floor(minCellY));
  const x1 = Math.min(dna.resolution - 1, Math.ceil(maxCellX) - 1);
  const y1 = Math.min(dna.resolution - 1, Math.ceil(maxCellY) - 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cx = (x + 0.5) * cs;
      const cy = (y + 0.5) * cs;
      if (inside(cx, cy)) out.push({ x, y, active: true });
    }
  }
  return out;
}

/** Rasterize one skeleton part onto the lattice (UPEM part coords). */
function rasterizePart(part: SkeletonPart, dna: GridStyleDNA): GridCell[] {
  const cs = cellSizeUPEM(dna.resolution);
  const toCells = (v: number) => v / cs;

  switch (part.type) {
    case "stem":
    case "crossbar": {
      const x0 = toCells(part.x);
      const y0 = toCells(part.y);
      const x1 = toCells(part.x + part.w);
      const y1 = toCells(part.y + part.h);
      // Cell center (UPEM) inside the rect.
      return scanCells(dna, x0, y0, x1, y1, (cx, cy) => {
        return cx >= part.x && cx < part.x + part.w && cy >= part.y && cy < part.y + part.h;
      });
    }
    case "oval": {
      return scanCells(
        dna,
        toCells(part.cx - part.rx),
        toCells(part.cy - part.ry),
        toCells(part.cx + part.rx),
        toCells(part.cy + part.ry),
        (cx, cy) => {
          const nx = (cx - part.cx) / part.rx;
          const ny = (cy - part.cy) / part.ry;
          return nx * nx + ny * ny <= 1;
        },
      );
    }
    case "arch": {
      const startDeg = part.startDeg ?? -90;
      const endDeg = part.endDeg ?? 90;
      const rOuter = part.r;
      const rInner = Math.max(0, part.r - part.w);
      return scanCells(
        dna,
        toCells(part.cx - rOuter),
        toCells(part.cy - rOuter),
        toCells(part.cx + rOuter),
        toCells(part.cy + rOuter),
        (cx, cy) => {
          const dx = cx - part.cx;
          const dy = cy - part.cy;
          const r = Math.hypot(dx, dy);
          if (r > rOuter || r < rInner) return false;
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          return angleInArc(angle, startDeg, endDeg);
        },
      );
    }
    case "hole": {
      // Holes are handled by the caller (removal), not by stamping.
      return [];
    }
    case "diagonal": {
      const minX = Math.min(part.x1, part.x2) - part.w / 2;
      const maxX = Math.max(part.x1, part.x2) + part.w / 2;
      const minY = Math.min(part.y1, part.y2) - part.w / 2;
      const maxY = Math.max(part.y1, part.y2) + part.w / 2;
      return scanCells(
        dna,
        toCells(minX),
        toCells(minY),
        toCells(maxX),
        toCells(maxY),
        (cx, cy) => distToSegment(cx, cy, part.x1, part.y1, part.x2, part.y2) <= part.w / 2,
      );
    }
  }
}

/** True when removing `cell` leaves all of its live neighbors mutually connected. */
function canRemove(cell: GridCell, live: Set<string>): boolean {
  const key = `${cell.x},${cell.y}`;
  const nbrs: Array<[number, number]> = [];
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as Array<[number, number]>) {
    const k = `${cell.x + dx},${cell.y + dy}`;
    if (live.has(k)) nbrs.push([cell.x + dx, cell.y + dy]);
  }
  if (nbrs.length <= 1) return true; // a leaf (or isolated cell) never disconnects the rest
  // BFS from the first neighbor over the set minus this cell.
  const seen = new Set<string>([`${nbrs[0][0]},${nbrs[0][1]}`]);
  const queue: Array<[number, number]> = [nbrs[0]];
  while (queue.length > 0) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as Array<[number, number]>) {
      const k = `${x + dx},${y + dy}`;
      if (k === key || seen.has(k) || !live.has(k)) continue;
      seen.add(k);
      queue.push([x + dx, y + dy]);
    }
  }
  return nbrs.every(([x, y]) => seen.has(`${x},${y}`));
}
export function rasterizeSkeleton(
  skeleton: CanonicalSkeleton,
  dna: GridStyleDNA,
  rng: () => number,
): GridCell[] {
  const stamped: GridCell[] = [];
  const holes: SkeletonPart[] = [];
  for (const part of skeleton.parts) {
    if (part.type === "hole") holes.push(part);
    else stamped.push(...rasterizePart(part, dna));
  }

  // Deterministic jitter: ±1 cell on one axis for a fraction of cells.
  // Decided SEQUENTIALLY against a live set: a shift is kept only if the
  // destination touches another live cell AND removing this cell leaves its
  // live neighbors mutually connected. Deciding all moves at once from the
  // original set lets several neighbors move away together and strand a
  // cell (or punch a hole in a one-cell wall) — the sequential check keeps
  // the shape 4-connected, so the outline stays one island + its holes.
  const live = new Set(stamped.map((c) => `${c.x},${c.y}`));
  const jittered: GridCell[] = [];
  for (const cell of stamped) {
    if (rng() >= JITTER_PROBABILITY) {
      jittered.push(cell);
      continue;
    }
    const axis = rng() < 0.5 ? "x" : "y";
    const dir = rng() < 0.5 ? -1 : 1;
    const nx = axis === "x" ? cell.x + dir : cell.x;
    const ny = axis === "y" ? cell.y + dir : cell.y;
    const inBounds = nx >= 0 && ny >= 0 && nx < dna.resolution && ny < dna.resolution;
    const touches =
      inBounds &&
      (
        [
          [nx + 1, ny],
          [nx - 1, ny],
          [nx, ny + 1],
          [nx, ny - 1],
        ] as Array<[number, number]>
      ).some(([x, y]) => (x !== cell.x || y !== cell.y) && live.has(`${x},${y}`));
    if (inBounds && touches && canRemove(cell, live)) {
      live.delete(`${cell.x},${cell.y}`);
      live.add(`${nx},${ny}`);
      jittered.push({ x: nx, y: ny, active: true });
    } else {
      jittered.push(cell);
    }
  }

  let cells = dedupeCells(jittered);

  // Fill diagonal-only gaps (4-connectivity) before hole removal, so the
  // union outlines a proper outer contour plus holes instead of pinching.
  cells = enforce4Connectivity(cells, dna.resolution);

  // Remove cells inside any hole.
  if (holes.length > 0) {
    const cs = cellSizeUPEM(dna.resolution);
    cells = cells.filter((cell) => {
      const [cx, cy] = [(cell.x + 0.5) * cs, (cell.y + 0.5) * cs];
      for (const hole of holes) {
        if (hole.type !== "hole") continue;
        const nx = (cx - hole.cx) / hole.rx;
        const ny = (cy - hole.cy) / hole.ry;
        if (nx * nx + ny * ny <= 1) return false;
      }
      return true;
    });
  }

  return cells;
}

/** Propagate a DNA to all 36 glyphs (A-Z + 0-9). */
export function propagate(dna: GridStyleDNA): Record<string, GridCell[]> {
  const rng = rngFromString(`vect3d:${dnaFingerprint(dna)}`);
  const out: Record<string, GridCell[]> = {};
  for (const skeleton of CANONICAL_SKELETONS) {
    const cells = rasterizeSkeleton(skeleton, dna, rng);
    out[skeleton.glyph] = dna.mergeMode === "boolean" ? mergeBoolean(cells, dna) : stampDiscrete(cells, dna);
  }
  return out;
}

/** Apply manual per-glyph overrides (PLAN.md §4.3): an override replaces the glyph's cells. */
export function applyOverrides(
  cells: Record<string, GridCell[]>,
  overrides: Record<string, GridCell[]>,
): Record<string, GridCell[]> {
  const out: Record<string, GridCell[]> = { ...cells };
  for (const [glyph, overrideCells] of Object.entries(overrides)) {
    out[glyph] = dedupeCells(overrideCells);
  }
  return out;
}

/** Propagate a DNA and apply overrides in one step. */
export function propagateWithOverrides(
  dna: GridStyleDNA,
  overrides: Record<string, GridCell[]>,
): Record<string, GridCell[]> {
  return applyOverrides(propagate(dna), overrides);
}
