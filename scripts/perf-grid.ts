/**
 * perf:grid — Phase 6 performance + memory smoke test.
 *
 * Measures (on this VM: 1.5 shared CPUs, 6 GB RAM — timings are noisy, so
 * budgets carry ~2x headroom over the worst observed value, not the mean):
 *   (a) propagate + cellsToPath for all 36 glyphs at resolutions 20 and 32
 *   (b) per-glyph cellsToPath + buildGlyph3D worst-case and mean (§6.1: the
 *       plan's 50ms per-glyph budget — measured worst is ~0.5ms, so the
 *       plan budget is kept as-is)
 *   (c) the §6.1 300-dot grid: union first, then extrude — walls must be
 *       ≤ 300 × wallsPerIsland (12) and monotonic in dot count
 *   (d) peak RSS during a max-resolution propagate + extrude-all-36 + one
 *       full export compile pass (all 5 formats, 36 glyphs)
 * Budgets are enforced: any failure exits non-zero.
 *
 * Measured on this VM (2026-11-27): res20 mean ~400ms / max ~740ms,
 * res32 mean ~780ms / max ~840ms, per-glyph worst 0.5ms, 300 dots = 3600
 * walls (12/dot), export pass ~500-630ms (budget 5s: ~8x, to absorb cold
 * Python startup on shared CPU), peak RSS ~80MB.
 */
import { access, constants, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  cellsToPath,
  cellsToPolys,
  makeDotGrid,
  propagate,
} from "../packages/grid-font-engine/src/index";
import { buildGlyph3D, unionPolys } from "../packages/geometry-engine/src/index";
import type { GlyphPath, GridStyleDNA } from "../packages/shared/src/index";

const GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];
const PROJECT_ROOT = resolve(import.meta.dir, "..");
const VENV_PYTHON = join(
  PROJECT_ROOT,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const COMPILE_PY = join(PROJECT_ROOT, "workers", "font-compiler", "compile.py");

// Budgets — see the header comment for the measured basis.
const BUDGETS = {
  propagateRes20Ms: 1500,
  propagateRes32Ms: 2000,
  perGlyphMs: 50,
  dotWallsPerIsland: 12,
  exportPassMs: 5_000,
  peakRssBytes: 1_073_741_824, // 1 GB (plan's 8 GB is the target machine's RAM; see PLAN.md)
};

interface Check {
  label: string;
  measured: string;
  budget: string;
  ok: boolean;
}
const checks: Check[] = [];
function check(label: string, measured: string, budget: string, ok: boolean): void {
  checks.push({ label, measured, budget, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${measured} (budget ${budget})`);
}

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

function stats(times: number[]): { mean: number; max: number } {
  return {
    mean: times.reduce((a, b) => a + b, 0) / times.length,
    max: Math.max(...times),
  };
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

async function resolvePython(): Promise<string> {
  if (process.env.VECT3D_PYTHON) return process.env.VECT3D_PYTHON;
  try {
    await access(VENV_PYTHON, constants.X_OK);
    return VENV_PYTHON;
  } catch {
    return process.platform === "win32" ? "python" : "python3";
  }
}

let peakRss = process.memoryUsage().rss;
function sampleRss(): void {
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
}

async function main(): Promise<number> {
  // (a) Full-alphabet propagate + outline at two resolutions.
  for (const [resolution, budget] of [
    [20, BUDGETS.propagateRes20Ms],
    [32, BUDGETS.propagateRes32Ms],
  ] as const) {
    const dna = dnaAt(resolution);
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const cells = propagate(dna);
      for (const g of GLYPHS) cellsToPath(g, cells[g], dna);
      times.push(performance.now() - t0);
      sampleRss();
    }
    const { mean, max } = stats(times);
    check(
      `propagate+cellsToPath 36 glyphs res ${resolution}`,
      `mean ${mean.toFixed(0)}ms max ${max.toFixed(0)}ms`,
      `≤ ${budget}ms`,
      max <= budget,
    );
  }

  // (b) Per-glyph outline + extrusion (fresh outlines each run, so the
  // extrude cache cannot hide the cost).
  const cells20 = propagate(dnaAt(20));
  const perGlyph: Array<[string, number]> = [];
  for (const g of GLYPHS) {
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const path = cellsToPath(g, cells20[g], dnaAt(20));
      buildGlyph3D(path, { depth: 80, bevelDepth: 0, taper: 0 }, 135, 45);
      times.push(performance.now() - t0);
    }
    perGlyph.push([g, stats(times).mean]);
    sampleRss();
  }
  const worst = perGlyph.reduce((a, b) => (b[1] > a[1] ? b : a));
  const meanPerGlyph = perGlyph.reduce((a, [, t]) => a + t, 0) / perGlyph.length;
  check(
    "per-glyph cellsToPath+buildGlyph3D worst",
    `${worst[0]} ${worst[1].toFixed(2)}ms (mean ${meanPerGlyph.toFixed(2)}ms)`,
    `≤ ${BUDGETS.perGlyphMs}ms`,
    worst[1] <= BUDGETS.perGlyphMs,
  );

  // (c) §6.1 multi-island dot grid: union first, then extrude.
  const wallCounts: number[] = [];
  for (const n of [100, 200, 300]) {
    const glyph = dotGridGlyph(n);
    const walls = buildGlyph3D(glyph, { depth: 80, bevelDepth: 0, taper: 0 }, 135, 45).walls.length;
    wallCounts.push(walls);
    sampleRss();
  }
  const [w100, w200, w300] = wallCounts;
  check(
    "300-dot grid walls",
    `${w300} walls (${(w300 / 300).toFixed(1)}/dot)`,
    `≤ ${300 * BUDGETS.dotWallsPerIsland}`,
    w300 <= 300 * BUDGETS.dotWallsPerIsland,
  );
  check(
    "dot-grid walls monotonic in count",
    `100→${w100} 200→${w200} 300→${w300}`,
    "strictly increasing",
    w100 < w200 && w200 < w300,
  );

  // (d) Memory smoke + full export compile pass at max resolution.
  const rssBefore = process.memoryUsage().rss;
  const cells32 = propagate(dnaAt(32));
  let totalWalls = 0;
  for (const g of GLYPHS) {
    const path = cellsToPath(g, cells32[g], dnaAt(32));
    totalWalls += buildGlyph3D(path, { depth: 80, bevelDepth: 0, taper: 0 }, 135, 45).walls.length;
    sampleRss();
  }
  console.log(`extrude-all-36 res 32: ${totalWalls} walls`);

  const tmp = await mkdtemp(join(tmpdir(), "vect3d-perf-"));
  try {
    const dna = dnaAt(20);
    const cells = propagate(dna);
    const glyphs: Record<string, GlyphPath> = {};
    for (const g of GLYPHS) glyphs[g] = cellsToPath(g, cells[g], dna);
    const recipePath = join(tmp, "recipe.json");
    await writeFile(recipePath, JSON.stringify({ name: "PerfFont", glyphs }));
    const outDir = join(tmp, "out");
    const python = await resolvePython();
    const t0 = performance.now();
    const proc = Bun.spawn(
      [
        python,
        COMPILE_PY,
        "--input",
        recipePath,
        "--outDir",
        outDir,
        "--formats",
        "ot-svg-otf,colrv1-ttf,colrv1-woff2,svg-sprites,png-sprites",
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    const sampler = setInterval(sampleRss, 50);
    const exitCode = await proc.exited;
    clearInterval(sampler);
    sampleRss();
    const exportMs = performance.now() - t0;
    const stderr = await new Response(proc.stderr).text();
    check(
      "full export compile pass (36 glyphs, 5 formats)",
      `${exportMs.toFixed(0)}ms, exit ${exitCode}`,
      `≤ ${BUDGETS.exportPassMs}ms, exit 0`,
      exitCode === 0 && exportMs <= BUDGETS.exportPassMs,
    );
    if (exitCode !== 0) console.log(`compiler stderr: ${stderr.slice(0, 500)}`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  sampleRss();

  const rssMB = (peakRss / 1048576).toFixed(0);
  check(
    "peak RSS (max-res propagate + extrude-all-36 + export pass)",
    `${rssMB}MB (started ${(rssBefore / 1048576).toFixed(0)}MB)`,
    `< ${(BUDGETS.peakRssBytes / 1073741824).toFixed(0)}GB`,
    peakRss < BUDGETS.peakRssBytes,
  );

  const failed = checks.filter((c) => !c.ok).length;
  console.log(`\nperf:grid: ${checks.length - failed}/${checks.length} checks passed`);
  return failed === 0 ? 0 : 1;
}

process.exitCode = await main();
