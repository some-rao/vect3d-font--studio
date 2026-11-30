import { describe, expect, test } from "bun:test";
import { applyOverrides, propagate, propagateWithOverrides, rasterizeSkeleton } from "./propagate";
import { skeletonFor } from "./skeletons";
import { rngFromString } from "./rng";
import type { GridStyleDNA } from "@vect3d/shared";

const testDNA: GridStyleDNA = {
  topology: "square",
  resolution: 20,
  cellGap: 0,
  cornerRadius: 0,
  mergeMode: "boolean",
  stemThickness: 2.4,
  crossbarHeight: 2,
  outerBevel: 0,
  diagonalSteps: 0,
  seeds: ["H", "O"],
};

const EXPECTED_GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

describe("propagate", () => {
  test("returns all 36 glyphs, each a non-empty cell set in bounds", () => {
    const out = propagate(testDNA);
    expect(Object.keys(out).sort()).toEqual([...EXPECTED_GLYPHS].sort());
    for (const glyph of EXPECTED_GLYPHS) {
      const cells = out[glyph];
      expect(cells.length).toBeGreaterThan(0);
      for (const cell of cells) {
        expect(cell.active).toBe(true);
        expect(cell.x).toBeGreaterThanOrEqual(0);
        expect(cell.x).toBeLessThan(testDNA.resolution);
        expect(cell.y).toBeGreaterThanOrEqual(0);
        expect(cell.y).toBeLessThan(testDNA.resolution);
      }
    }
  });

  test("deterministic: propagate(dna) === propagate(dna) deep-equal", () => {
    expect(propagate(testDNA)).toEqual(propagate(testDNA));
  });

  test("discrete mode also returns 36 valid glyphs", () => {
    const out = propagate({ ...testDNA, mergeMode: "discrete" });
    expect(Object.keys(out)).toHaveLength(36);
    for (const glyph of EXPECTED_GLYPHS) {
      expect(out[glyph].length).toBeGreaterThan(0);
    }
  });

  test("dot and triangle topologies propagate too", () => {
    for (const topology of ["dot", "triangle"] as const) {
      const out = propagate({ ...testDNA, topology });
      expect(Object.keys(out)).toHaveLength(36);
      expect(out["H"].length).toBeGreaterThan(0);
      expect(out["O"].length).toBeGreaterThan(0);
    }
  });

  test("completes in under 1s for 36 glyphs", () => {
    const start = Date.now();
    propagate(testDNA);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe("rasterizeSkeleton", () => {
  test("H covers both stem regions", () => {
    const cells = rasterizeSkeleton(skeletonFor("H")!, testDNA, rngFromString("test-h"));
    expect(cells.length).toBeGreaterThan(40);
    const xs = cells.map((c) => c.x);
    const ys = cells.map((c) => c.y);
    expect(Math.min(...xs)).toBeLessThanOrEqual(3);
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(11);
    expect(Math.min(...ys)).toBeLessThanOrEqual(1);
    expect(Math.max(...ys)).toBeGreaterThanOrEqual(12);
  });

  test("O keeps its hole empty and its ring non-empty", () => {
    const cells = rasterizeSkeleton(skeletonFor("O")!, testDNA, rngFromString("test-o"));
    expect(cells.length).toBeGreaterThan(20);
    // No cell center may sit inside the hole ellipse (400,350, rx 180, ry 230).
    for (const cell of cells) {
      const cx = (cell.x + 0.5) * 50;
      const cy = (cell.y + 0.5) * 50;
      const nx = (cx - 400) / 180;
      const ny = (cy - 350) / 230;
      expect(nx * nx + ny * ny).toBeGreaterThan(1);
    }
    // The ring has cells in the upper region.
    expect(cells.some((c) => c.y >= 12)).toBe(true);
  });
});

describe("applyOverrides / propagateWithOverrides", () => {
  test("an override replaces that glyph's cells only", () => {
    const base = propagate(testDNA);
    const override = [
      { x: 0, y: 0, active: true },
      { x: 1, y: 0, active: true },
    ];
    const out = applyOverrides(base, { H: override });
    expect(out["H"]).toEqual(override);
    expect(out["O"]).toEqual(base["O"]);
  });

  test("propagateWithOverrides applies overrides in one step", () => {
    const out = propagateWithOverrides(testDNA, { A: [{ x: 5, y: 5, active: true }] });
    expect(out["A"]).toEqual([{ x: 5, y: 5, active: true }]);
    expect(Object.keys(out)).toHaveLength(36);
  });
});
