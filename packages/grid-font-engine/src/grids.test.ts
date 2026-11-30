import { describe, expect, test } from "bun:test";
import {
  cellPolygon,
  cellSizeUPEM,
  makeDotGrid,
  makeSquareGrid,
  makeTriangleGrid,
  neighborsTri,
} from "./grids";
import { polyArea, unionPolys } from "@vect3d/geometry-engine";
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

describe("cellSizeUPEM", () => {
  test("resolution 10 -> 100 UPEM per cell", () => {
    expect(cellSizeUPEM(10)).toBe(100);
  });

  test("resolution 20 -> 50 UPEM per cell", () => {
    expect(cellSizeUPEM(20)).toBe(50);
  });
});

describe("makeSquareGrid / makeDotGrid", () => {
  test("4x4 grid has 16 active cells in bounds", () => {
    const cells = makeSquareGrid(4);
    expect(cells).toHaveLength(16);
    for (const c of cells) {
      expect(c.active).toBe(true);
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x).toBeLessThan(4);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeLessThan(4);
    }
  });

  test("dot grid has the same lattice", () => {
    expect(makeDotGrid(4)).toHaveLength(16);
  });
});

describe("makeTriangleGrid + neighborsTri (PLAN.md §6.2)", () => {
  test("orientation alternates with parity", () => {
    const cells = makeTriangleGrid(4);
    expect(cells).toHaveLength(16);
    const at = (x: number, y: number) => cells.find((c) => c.x === x && c.y === y)!;
    expect(at(0, 0).up).toBe(true);
    expect(at(1, 0).up).toBe(false);
    expect(at(0, 1).up).toBe(false);
    expect(at(1, 1).up).toBe(true);
  });

  test("interior cell has 6 neighbors", () => {
    expect(neighborsTri(1, 1, 4)).toHaveLength(6);
  });

  test("neighbor graph is symmetric", () => {
    const res = 4;
    for (let y = 0; y < res; y++) {
      for (let x = 0; x < res; x++) {
        for (const n of neighborsTri(x, y, res)) {
          const back = neighborsTri(n.x, n.y, res);
          expect(back.some((b) => b.x === x && b.y === y)).toBe(true);
        }
      }
    }
  });

  test("boundary cell neighbors stay in bounds", () => {
    for (const n of neighborsTri(0, 0, 4)) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThan(4);
      expect(n.y).toBeLessThan(4);
    }
  });

  test("every triangle cell polygon has area > 0", () => {
    const triDNA: GridStyleDNA = { ...squareDNA, topology: "triangle" };
    for (const cell of makeTriangleGrid(4)) {
      expect(polyArea(cellPolygon(cell, triDNA))).toBeGreaterThan(0);
    }
  });

  test("union of two neighboring triangles has area close to the sum", () => {
    const triDNA: GridStyleDNA = { ...squareDNA, topology: "triangle" };
    const a = cellPolygon({ x: 1, y: 1, active: true }, triDNA);
    const b = cellPolygon({ x: 2, y: 1, active: true }, triDNA);
    const areaA = polyArea(a);
    const areaB = polyArea(b);
    const unionArea = unionPolys([a, b]).reduce((sum, p) => sum + polyArea(p), 0);
    expect(unionArea).toBeGreaterThan(0.99 * (areaA + areaB));
    expect(unionArea).toBeLessThanOrEqual(1.01 * (areaA + areaB));
  });
});

describe("cellPolygon", () => {
  test("square cell is a 100x100 rect at resolution 10, gap 0", () => {
    const poly = cellPolygon({ x: 2, y: 3, active: true }, squareDNA);
    expect(poly).toHaveLength(4);
    expect(polyArea(poly)).toBeCloseTo(10000, 0);
  });

  test("cellGap shrinks the square", () => {
    const gapped: GridStyleDNA = { ...squareDNA, cellGap: 0.1 };
    const poly = cellPolygon({ x: 2, y: 3, active: true }, gapped);
    expect(polyArea(poly)).toBeCloseTo(90 * 90, 0);
  });

  test("cornerRadius turns the square into an octagon with less area", () => {
    const rounded: GridStyleDNA = { ...squareDNA, cornerRadius: 0.5 };
    const poly = cellPolygon({ x: 2, y: 3, active: true }, rounded);
    expect(poly).toHaveLength(8);
    // Square 100x100 minus 4 corner triangles of legs 50: 10000 - 4*1250 = 5000.
    expect(polyArea(poly)).toBeCloseTo(5000, 0);
  });

  test("dot cell is a 12-gon with area close to pi r^2", () => {
    const dotDNA: GridStyleDNA = { ...squareDNA, topology: "dot" };
    const poly = cellPolygon({ x: 2, y: 3, active: true }, dotDNA);
    expect(poly).toHaveLength(12);
    expect(polyArea(poly)).toBeGreaterThan(0.9 * Math.PI * 50 * 50);
    expect(polyArea(poly)).toBeLessThan(Math.PI * 50 * 50);
  });

  test("triangle cell has 3 points and positive area", () => {
    const triDNA: GridStyleDNA = { ...squareDNA, topology: "triangle" };
    const up = cellPolygon({ x: 0, y: 0, active: true }, triDNA);
    const down = cellPolygon({ x: 1, y: 0, active: true }, triDNA);
    expect(up).toHaveLength(3);
    expect(down).toHaveLength(3);
    expect(polyArea(up)).toBeGreaterThan(0);
    expect(polyArea(down)).toBeGreaterThan(0);
    expect(up).not.toEqual(down);
  });
});
