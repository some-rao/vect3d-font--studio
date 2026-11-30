import { describe, expect, test } from "bun:test";
import { cellsToPath } from "./cellsToPath";
import { propagate } from "./propagate";
import type { GlyphPath, GridCell, GridStyleDNA } from "@vect3d/shared";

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

function pathBBox(path: GlyphPath): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const sp of path.subPaths) {
    for (const cmd of sp.commands) {
      if (cmd.type === "M" || cmd.type === "L") {
        if (cmd.x < x0) x0 = cmd.x;
        if (cmd.y < y0) y0 = cmd.y;
        if (cmd.x > x1) x1 = cmd.x;
        if (cmd.y > y1) y1 = cmd.y;
      }
    }
  }
  return { x0, y0, x1, y1 };
}

describe("cellsToPath", () => {
  test("H in boolean mode is one valid GlyphPath in the 1000 box", () => {
    const cells = propagate(testDNA)["H"];
    const path = cellsToPath("H", cells, testDNA);
    expect(path.glyph).toBe("H");
    expect(path.upem).toBe(1000);
    expect(path.subPaths.length).toBe(1);
    for (const sp of path.subPaths) {
      for (const cmd of sp.commands) {
        if (cmd.type === "M" || cmd.type === "L") {
          expect(Number.isFinite(cmd.x)).toBe(true);
          expect(Number.isFinite(cmd.y)).toBe(true);
          expect(cmd.x).toBeGreaterThanOrEqual(0);
          expect(cmd.x).toBeLessThanOrEqual(1000);
          expect(cmd.y).toBeGreaterThanOrEqual(0);
          expect(cmd.y).toBeLessThanOrEqual(1000);
        }
      }
    }
  });

  test("discrete mode keeps every cell as its own subPath", () => {
    const cells = propagate(testDNA)["H"];
    const discrete = cellsToPath("H", cells, { ...testDNA, mergeMode: "discrete" });
    expect(discrete.subPaths.length).toBe(cells.length);
    expect(discrete.subPaths.length).toBeGreaterThan(1);
  });

  test("O keeps its hole: boolean mode gives 2 subPaths", () => {
    const cells = propagate(testDNA)["O"];
    const path = cellsToPath("O", cells, testDNA);
    expect(path.subPaths.length).toBe(2);
  });

  test("a narrow glyph is NOT stretched to full width (no rescale)", () => {
    const cells = propagate(testDNA)["I"];
    const path = cellsToPath("I", cells, testDNA);
    const bbox = pathBBox(path);
    expect(bbox.x1 - bbox.x0).toBeLessThan(500);
  });

  test("same cells + DNA returns the cached object", () => {
    const cells = propagate(testDNA)["H"];
    expect(cellsToPath("H", cells, testDNA)).toBe(cellsToPath("H", cells, testDNA));
  });

  test("different DNA gives a different path object", () => {
    const cells = propagate(testDNA)["H"];
    const a = cellsToPath("H", cells, testDNA);
    const b = cellsToPath("H", cells, { ...testDNA, cellGap: 0.2 });
    expect(a).not.toBe(b);
  });

  test("snap tolerance (PLAN.md §6.6): dots 4 UPEM apart merge, 7 apart do not", () => {
    const dots: GridCell[] = [
      { x: 10, y: 10, active: true },
      { x: 11, y: 10, active: true },
    ];
    const merged = cellsToPath("X", dots, {
      ...testDNA,
      topology: "dot",
      resolution: 100,
      cellGap: 0.4, // dot radius 3, gap between edges = 4 UPEM
    });
    expect(merged.subPaths.length).toBe(1);

    const separate = cellsToPath("X", dots, {
      ...testDNA,
      topology: "dot",
      resolution: 100,
      cellGap: 0.7, // dot radius 1.5, gap between edges = 7 UPEM
    });
    expect(separate.subPaths.length).toBe(2);
  });

  test("propagate + cellsToPath for all 36 glyphs completes in under 1s", () => {
    const start = Date.now();
    const all = propagate(testDNA);
    for (const [glyph, cells] of Object.entries(all)) {
      cellsToPath(glyph, cells, testDNA);
    }
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
