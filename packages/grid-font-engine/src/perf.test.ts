import { expect, test } from "bun:test";
import { cellsToPath, cellsToPolys, makeDotGrid, propagate } from "./index";
import { buildGlyph3D, unionPolys } from "@vect3d/geometry-engine";
import type { GlyphPath, GridStyleDNA } from "@vect3d/shared";

/**
 * Phase 6 perf budgets (bun-test copy of scripts/perf-grid.ts).
 * Margins are ~3x the measured mean on this VM (1.5 shared CPUs — noisy),
 * so the gate stays green under shared-CPU flakiness; the script itself
 * enforces the tighter ~2x budgets. The export compile pass is script-only
 * (too slow for a unit test).
 */
const GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

function dnaAt(resolution: number, topology: GridStyleDNA["topology"] = "square"): GridStyleDNA {
  return {
    topology,
    resolution,
    cellGap: 0,
    cornerRadius: 0,
    mergeMode: "boolean",
    stemThickness: 2.4,
    crossbarHeight: 2,
    outerBevel: 0,
    diagonalSteps: 0,
    seeds: ["H", "O"],
  };
}

function mean(times: number[]): number {
  return times.reduce((a, b) => a + b, 0) / times.length;
}

function dotGridGlyph(n: number): GlyphPath {
  const cells = makeDotGrid(18).slice(0, n); // 18² = 324 dots
  const dna = dnaAt(18, "dot");
  const union = unionPolys(cellsToPolys(cells, dna));
  return {
    glyph: "dots",
    upem: 1000,
    subPaths: union.map((poly) => ({
      commands: [
        ...poly.map(([x, y], i) =>
          i === 0 ? { type: "M" as const, x, y } : { type: "L" as const, x, y },
        ),
        { type: "Z" as const },
      ],
    })),
  };
}

test("perf: propagate+cellsToPath 36 glyphs within budget", () => {
  for (const [resolution, budget] of [
    [20, 1200],
    [32, 2400],
  ] as const) {
    const dna = dnaAt(resolution);
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      const cells = propagate(dna);
      for (const g of GLYPHS) cellsToPath(g, cells[g], dna);
      times.push(performance.now() - t0);
    }
    expect(mean(times)).toBeLessThan(budget);
  }
  // 3 iterations at res 20 + 32 can exceed Bun's 5s default on a loaded
  // machine even though each mean stays inside the budget above.
}, 30_000);

test("perf: per-glyph cellsToPath+extrudeWalls within the §6.1 50ms budget", () => {
  const dna = dnaAt(20);
  const cells = propagate(dna);
  let worst = 0;
  for (const g of GLYPHS) {
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      const path = cellsToPath(g, cells[g], dna);
      buildGlyph3D(path, { depth: 80, bevelDepth: 0, taper: 0 }, 135, 45);
      times.push(performance.now() - t0);
    }
    worst = Math.max(worst, mean(times));
  }
  expect(worst).toBeLessThan(50);
});

test("perf: 300-dot grid walls bounded and monotonic (§6.1)", () => {
  const wallCounts: number[] = [];
  for (const n of [100, 200, 300]) {
    const glyph = dotGridGlyph(n);
    wallCounts.push(
      buildGlyph3D(glyph, { depth: 80, bevelDepth: 0, taper: 0 }, 135, 45).walls.length,
    );
  }
  const [w100, w200, w300] = wallCounts;
  expect(w300).toBeLessThanOrEqual(300 * 12);
  expect(w100).toBeLessThan(w200);
  expect(w200).toBeLessThan(w300);
});

test("perf: peak RSS stays far below 1 GB during max-res propagate + extrude-all-36", () => {
  const dna = dnaAt(32);
  const cells = propagate(dna);
  for (const g of GLYPHS) {
    const path = cellsToPath(g, cells[g], dna);
    buildGlyph3D(path, { depth: 80, bevelDepth: 0, taper: 0 }, 135, 45);
  }
  expect(process.memoryUsage().rss).toBeLessThan(1_073_741_824);
});
