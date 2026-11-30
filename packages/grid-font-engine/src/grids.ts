import type { GridCell, GridStyleDNA } from "@vect3d/shared";

/**
 * Grid lattices (PLAN.md §3). The lattice covers the 1000 UPEM box:
 * cell (x, y) spans [x*cs, (x+1)*cs] x [y*cs, (y+1)*cs] with cs = 1000/resolution.
 * x grows left-to-right, y grows bottom-to-top (y-up, like GlyphPath).
 */

/** Cell size in UPEM for a resolution. */
export function cellSizeUPEM(resolution: number): number {
  return 1000 / resolution;
}

/** Center of a cell in UPEM coordinates. */
export function cellCenterUPEM(cell: GridCell, resolution: number): [number, number] {
  const cs = cellSizeUPEM(resolution);
  return [(cell.x + 0.5) * cs, (cell.y + 0.5) * cs];
}

/** Square grid: every cell of a resolution x resolution lattice. */
export function makeSquareGrid(resolution: number): GridCell[] {
  const cells: GridCell[] = [];
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      cells.push({ x, y, active: true });
    }
  }
  return cells;
}

/** Dot grid: disks at the same lattice points as the square grid. */
export function makeDotGrid(resolution: number): GridCell[] {
  return makeSquareGrid(resolution);
}

/** A triangle cell knows its orientation (alternating pointy-top / pointy-bottom). */
export interface TriangleCell extends GridCell {
  up: boolean;
}

/** Triangle grid: equilateral triangles, pointy-top, alternating orientation. */
export function makeTriangleGrid(resolution: number): TriangleCell[] {
  const cells: TriangleCell[] = [];
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      cells.push({ x, y, active: true, up: (x + y) % 2 === 0 });
    }
  }
  return cells;
}

/**
 * The 6 neighbors of a triangle cell (PLAN.md §6.2). The diagonal pair
 * alternates with the cell's parity, which keeps the graph symmetric:
 * if B is a neighbor of A, A is a neighbor of B.
 */
export function neighborsTri(
  x: number,
  y: number,
  resolution: number,
): Array<{ x: number; y: number }> {
  const even = (x + y) % 2 === 0;
  const deltas = even
    ? [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [-1, -1],
      ]
    : [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, -1],
        [-1, 1],
      ];
  return deltas
    .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < resolution && p.y < resolution);
}

/** Polygon (UPEM) of one stamped cell for the DNA's topology. */
export function cellPolygon(cell: GridCell, dna: GridStyleDNA): number[][] {
  const cs = cellSizeUPEM(dna.resolution);
  const gap = (dna.cellGap * cs) / 2;
  const x0 = cell.x * cs + gap;
  const x1 = (cell.x + 1) * cs - gap;
  const y0 = cell.y * cs + gap;
  const y1 = (cell.y + 1) * cs - gap;
  if (x1 <= x0 || y1 <= y0) return [];

  if (dna.topology === "dot") {
    // 12-gon approximating a disk of radius (cs - gap)/2 at the cell center.
    const cx = (cell.x + 0.5) * cs;
    const cy = (cell.y + 0.5) * cs;
    const r = (cs - dna.cellGap * cs) / 2;
    const pts: number[][] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return pts;
  }

  if (dna.topology === "triangle") {
    const cx = (cell.x + 0.5) * cs;
    const up = (cell.x + cell.y) % 2 === 0;
    return up
      ? [
          [cx, y1],
          [x0, y0],
          [x1, y0],
        ]
      : [
          [cx, y0],
          [x0, y1],
          [x1, y1],
        ];
  }

  // Square: rect, or an octagon when cornerRadius cuts the corners.
  if (dna.cornerRadius <= 0) {
    return [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
  }
  const cut = Math.min(dna.cornerRadius * (x1 - x0), (x1 - x0) / 2, (y1 - y0) / 2);
  return [
    [x0 + cut, y0],
    [x1 - cut, y0],
    [x1, y0 + cut],
    [x1, y1 - cut],
    [x1 - cut, y1],
    [x0 + cut, y1],
    [x0, y1 - cut],
    [x0, y0 + cut],
  ];
}
