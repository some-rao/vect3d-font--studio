import { cellsToPath, propagateWithOverrides } from "@vect3d/grid-font-engine";
import type { GlyphPath, GridCell, GridStyleDNA } from "@vect3d/shared";

export const GRID_GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

export interface GridComputation {
  cells: Record<string, GridCell[]>;
  outlines: Record<string, GlyphPath>;
}

/**
 * Pure, DOM-free A–Z recalculation: propagate a DNA to all 36 glyphs,
 * apply per-glyph painted overrides, then convert each glyph's cells to its
 * outline. Runs identically on the main thread, in a Web Worker, and under
 * `bun test` — no Worker/DOM APIs in here.
 */
export function computeGrid(
  dna: GridStyleDNA,
  overrides: Record<string, GridCell[]>,
): GridComputation {
  const cells = propagateWithOverrides(dna, overrides);
  const outlines: Record<string, GlyphPath> = {};
  for (const glyph of GRID_GLYPHS) {
    outlines[glyph] = cellsToPath(glyph, cells[glyph] ?? [], dna);
  }
  return { cells, outlines };
}
