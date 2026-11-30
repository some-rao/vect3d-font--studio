#!/usr/bin/env bun
/**
 * Export a Vect3D font end-to-end from the repo root.
 *
 *   bun scripts/export-font.ts [--recipe recipe.json] [--outDir exports/MyFont] [--formats ot-svg-otf,colrv1-ttf]
 *
 * Without --recipe it builds a recipe from the default grid DNA (all 36
 * glyphs A-Z + 0-9). Artifacts land in --outDir (default exports/<name>/).
 */
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { cellsToPath, propagate } from "../packages/grid-font-engine/src/index.ts";
import { DEFAULT_DNA } from "../apps/web/src/studio/store/useStudioStore.ts";
import { runExport } from "../apps/web/src/studio/export/export-runner.ts";
import type { ExportFormat } from "../packages/shared/src/types/font.ts";
import type { GlyphPath } from "../packages/shared/src/types/glyph.ts";

const ALL_FORMATS: ExportFormat[] = [
  "ot-svg-otf",
  "colrv1-ttf",
  "colrv1-woff2",
  "svg-sprites",
  "png-sprites",
];
const GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

function parseArgs(argv: string[]): { recipe?: string; outDir?: string; formats?: string } {
  const out: { recipe?: string; outDir?: string; formats?: string } = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--recipe") out.recipe = argv[++i];
    else if (arg === "--outDir") out.outDir = argv[++i];
    else if (arg === "--formats") out.formats = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: bun scripts/export-font.ts [--recipe recipe.json] [--outDir dir] [--formats f1,f2]",
      );
      process.exit(0);
    } else {
      console.error(`export-font: unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return out;
}

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_.-]/g, "-") || "Vect3DFont";
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  let name: string;
  let glyphs: Record<string, GlyphPath>;
  if (args.recipe) {
    const raw = await readFile(resolve(args.recipe), "utf-8");
    const data = JSON.parse(raw) as { name?: unknown; glyphs?: unknown };
    if (typeof data.name !== "string" || !data.name.trim()) {
      console.error("export-font: recipe has no name");
      return 2;
    }
    if (typeof data.glyphs !== "object" || data.glyphs === null) {
      console.error("export-font: recipe has no glyphs");
      return 2;
    }
    name = data.name;
    glyphs = data.glyphs as Record<string, GlyphPath>;
  } else {
    name = "Vect3DFont";
    const cells = propagate(DEFAULT_DNA);
    glyphs = {};
    for (const g of GLYPHS) glyphs[g] = cellsToPath(g, cells[g], DEFAULT_DNA);
  }
  const formats: ExportFormat[] = args.formats
    ? (args.formats.split(",").map((f) => f.trim()).filter(Boolean) as ExportFormat[])
    : [...ALL_FORMATS];
  const outDir = resolve(args.outDir ?? join("exports", sanitize(name)));
  await mkdir(outDir, { recursive: true });
  console.log(`export-font: ${name} — ${Object.keys(glyphs).length} glyphs, formats: ${formats.join(", ")}`);
  const result = await runExport({ recipe: { name, glyphs }, formats, outDir });
  let total = 0;
  for (const a of result.artifacts) {
    total += a.sizeBytes;
    console.log(`  ${a.fileName} — ${a.sizeBytes} bytes`);
  }
  console.log(`export-font: ${result.artifacts.length} artifacts, ${total} bytes total -> ${outDir}`);
  return 0;
}

process.exit(await main());
