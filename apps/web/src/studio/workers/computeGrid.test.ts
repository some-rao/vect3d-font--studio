import { expect, test } from "bun:test";
import { computeGrid, GRID_GLYPHS } from "./computeGrid";
import { cellsToPath, propagate } from "@vect3d/grid-font-engine";
import type { GridStyleDNA } from "@vect3d/shared";

const DNA: GridStyleDNA = {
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

test("computeGrid returns all 36 glyphs, non-empty", () => {
  const { cells, outlines } = computeGrid(DNA, {});
  expect(Object.keys(cells).sort()).toEqual([...GRID_GLYPHS].sort());
  for (const g of GRID_GLYPHS) {
    expect(cells[g].length).toBeGreaterThan(0);
    expect(outlines[g].subPaths.length).toBeGreaterThan(0);
  }
});

test("computeGrid is deterministic", () => {
  expect(computeGrid(DNA, {})).toEqual(computeGrid(DNA, {}));
});

test("computeGrid applies overrides", () => {
  const { cells, outlines } = computeGrid(DNA, {
    A: [],
    B: [{ x: 0, y: 0, active: true }],
  });
  expect(cells["A"]).toEqual([]);
  expect(outlines["A"].subPaths).toEqual([]);
  expect(cells["B"]).toEqual([{ x: 0, y: 0, active: true }]);
  expect(outlines["B"].subPaths.length).toBeGreaterThan(0);
});

test("computeGrid matches direct propagate + cellsToPath", () => {
  const { cells, outlines } = computeGrid(DNA, {});
  const direct = propagate(DNA);
  expect(cells).toEqual(direct);
  for (const g of GRID_GLYPHS) {
    expect(outlines[g]).toEqual(cellsToPath(g, direct[g], DNA));
  }
});
