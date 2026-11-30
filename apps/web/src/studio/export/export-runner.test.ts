import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { GlyphPath } from "@vect3d/shared";
import { cellsToPath, propagate } from "@vect3d/grid-font-engine";
import { DEFAULT_DNA } from "../store/useStudioStore";
import { runExport } from "./export-runner";

function buildRecipe(): { name: string; glyphs: Record<string, GlyphPath> } {
  const cells = propagate(DEFAULT_DNA);
  const glyphs: Record<string, GlyphPath> = {};
  for (const g of ["A", "O", "H"]) {
    glyphs[g] = cellsToPath(g, cells[g], DEFAULT_DNA);
  }
  return { name: "RunnerTest", glyphs };
}

async function tempExportDirs(): Promise<string[]> {
  const entries = await readdir(tmpdir());
  return entries.filter((e) => e.startsWith("vect3d-export-"));
}

describe("runExport", () => {
  test("success path: artifacts exist, sizes > 0, sha256 matches the manifest", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "vect3d-test-out-"));
    try {
      const result = await runExport({
        recipe: buildRecipe(),
        formats: ["ot-svg-otf", "colrv1-ttf", "colrv1-woff2", "svg-sprites", "png-sprites"],
        outDir,
      });
      expect(result.artifacts.length).toBe(7); // 3 fonts + sprite + 3 pngs
      for (const a of result.artifacts) {
        expect(a.sizeBytes).toBeGreaterThan(0);
        const data = await readFile(join(outDir, a.fileName));
        expect(data.byteLength).toBe(a.sizeBytes);
        expect(createHash("sha256").update(data).digest("hex")).toBe(a.sha256);
      }
      const manifest = JSON.parse(await readFile(join(outDir, "manifest.json"), "utf-8"));
      expect(manifest.recipe).toBe("RunnerTest");
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });

  test("cleanup: no vect3d-export-* temp dir remains after runExport", async () => {
    const before = await tempExportDirs();
    await runExport({ recipe: buildRecipe(), formats: ["colrv1-ttf"] });
    const after = await tempExportDirs();
    expect(after).toEqual(before);
  });

  test("malformed recipe throws", async () => {
    const bad = { name: "Bad", glyphs: { A: { glyph: "A", upem: 2048, subPaths: [] } } } as never;
    await expect(runExport({ recipe: bad, formats: ["colrv1-ttf"] })).rejects.toThrow(/upem/);
  });

  test("unknown format throws", async () => {
    await expect(
      runExport({ recipe: buildRecipe(), formats: ["not-a-format" as never] }),
    ).rejects.toThrow(/unknown format/);
  });
});
