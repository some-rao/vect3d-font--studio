import { describe, expect, test } from "bun:test";
import { cellsToPolys, dedupeCells, enforce4Connectivity, mergeBoolean, pointInPolys, stampDiscrete } from "./cells";
import { cellPolygon, cellSizeUPEM } from "./grids";
import { polyArea } from "@vect3d/geometry-engine";
import type { GridStyleDNA } from "@vect3d/shared";

const squareDNA: GridStyleDNA = {
  topology: "square",
  resolution: 10,
  cellGap: 0,
  cornerRadius: 0,
  mergeMode: "boolean",
  stemThickness: 2,
  crossbarHeight: 2,
  outerBevel: 0,
  diagonalSteps: 0,
  seeds: ["H", "O"],
};

describe("dedupeCells", () => {
  test("removes duplicates, drops inactive, sorts by y then x", () => {
    const cells = dedupeCells([
      { x: 2, y: 1, active: true },
      { x: 1, y: 1, active: true },
      { x: 2, y: 1, active: true },
      { x: 0, y: 0, active: false },
    ]);
    expect(cells).toEqual([
      { x: 1, y: 1, active: true },
      { x: 2, y: 1, active: true },
    ]);
  });
});

describe("stampDiscrete", () => {
  test("is the identity modulo canonicalization", () => {
    const cells = [
      { x: 1, y: 0, active: true },
      { x: 0, y: 0, active: true },
    ];
    expect(stampDiscrete(cells, squareDNA)).toEqual([
      { x: 0, y: 0, active: true },
      { x: 1, y: 0, active: true },
    ]);
  });
});

describe("cellsToPolys", () => {
  test("square cell polygon area is (cellSize - gap)^2", () => {
    const polys = cellsToPolys([{ x: 0, y: 0, active: true }], squareDNA);
    expect(polys).toHaveLength(1);
    expect(polyArea(polys[0])).toBeCloseTo(10000, 0);
  });

  test("cellSizeUPEM agrees with the polygon bounds", () => {
    const cs = cellSizeUPEM(squareDNA.resolution);
    expect(cs).toBe(100);
    const poly = cellPolygon({ x: 3, y: 2, active: true }, squareDNA);
    const xs = poly.map((p) => p[0]);
    expect(Math.min(...xs)).toBe(300);
    expect(Math.max(...xs)).toBe(400);
  });
});

describe("pointInPolys", () => {
  test("inside a square, outside it", () => {
    const square = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    expect(pointInPolys(5, 5, [square])).toBe(true);
    expect(pointInPolys(15, 5, [square])).toBe(false);
  });

  test("a hole contour makes the center outside (winding cancels)", () => {
    const outer = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const hole = [
      [3, 3],
      [3, 7],
      [7, 7],
      [7, 3],
    ]; // opposite winding
    expect(pointInPolys(5, 5, [outer, hole])).toBe(false);
    expect(pointInPolys(1, 1, [outer, hole])).toBe(true);
  });
});

describe("enforce4Connectivity", () => {
  test("fills one orthogonal cell between a diagonal-only pair", () => {
    const cells = enforce4Connectivity(
      [
        { x: 0, y: 0, active: true },
        { x: 1, y: 1, active: true },
      ],
      10,
    );
    expect(cells.length).toBe(3);
    expect(cells.some((c) => (c.x === 1 && c.y === 0) || (c.x === 0 && c.y === 1))).toBe(true);
  });

  test("adds nothing when already 4-connected", () => {
    const block = [
      { x: 1, y: 1, active: true },
      { x: 2, y: 1, active: true },
      { x: 1, y: 2, active: true },
      { x: 2, y: 2, active: true },
    ];
    expect(enforce4Connectivity(block, 10)).toHaveLength(4);
  });

  test("does not fill outside the lattice", () => {
    const cells = enforce4Connectivity(
      [
        { x: 0, y: 0, active: true },
        { x: 1, y: 1, active: true },
      ],
      2,
    );
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x).toBeLessThan(2);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeLessThan(2);
    }
  });
});

describe("mergeBoolean", () => {
  test("a 2x2 block stays whole", () => {
    const block = [
      { x: 1, y: 1, active: true },
      { x: 2, y: 1, active: true },
      { x: 1, y: 2, active: true },
      { x: 2, y: 2, active: true },
    ];
    expect(mergeBoolean(block, squareDNA)).toHaveLength(4);
  });

  test("two far-apart cells both survive, no spurious merge", () => {
    const cells = [
      { x: 0, y: 0, active: true },
      { x: 9, y: 9, active: true },
    ];
    expect(mergeBoolean(cells, squareDNA)).toHaveLength(2);
  });

  test("empty input returns empty", () => {
    expect(mergeBoolean([], squareDNA)).toEqual([]);
  });

  test("square and dot lattices are the identity (union fast path)", () => {
    // Every square/dot stamp contains its own cell centre and no other, so
    // re-rasterizing the snapped union cannot add or remove cells. Guard the
    // fast path against regressions by comparing with plain canonicalization
    // on a connected shape plus a separated island.
    const shape = [
      { x: 1, y: 1, active: true },
      { x: 2, y: 1, active: true },
      { x: 3, y: 1, active: true },
      { x: 1, y: 2, active: true },
      { x: 2, y: 2, active: true },
      { x: 1, y: 3, active: true },
      { x: 7, y: 7, active: true },
    ];
    for (const topology of ["square", "dot"] as const) {
      for (const cellGap of [0, 0.25, 0.5]) {
        const dna = { ...squareDNA, topology, cellGap };
        expect(mergeBoolean(shape, dna)).toEqual(dedupeCells(shape));
      }
    }
  });
});
