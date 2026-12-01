import { applyOverrides, cellsToPath, propagate } from "@vect3d/grid-font-engine";
import type { GlyphPath, GridCell, GridStyleDNA } from "@vect3d/shared";

export const GRID_GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

export interface GridComputation {
  cells: Record<string, GridCell[]>;
  outlines: Record<string, GlyphPath>;
}

/**
 * Pure, DOM-free DNA propagation. This is the only expensive part of the grid
 * pipeline (~90ms for all 36 glyphs at resolution 20), so it is what the
 * worker runs. Outlines are intentionally *not* computed here: painting a
 * cell only changes one glyph, and re-outlining one glyph costs <1ms.
 */
export function propagateGrid(dna: GridStyleDNA): Record<string, GridCell[]> {
  return propagate(dna);
}

/**
 * Apply per-glyph painted overrides to an already-propagated base and turn
 * each glyph's cells into its outline. Cheap enough to run on the main thread
 * for every paint stroke: `cellsToPath` caches by cells-array identity, so
 * only the edited glyph is re-outlined.
 */
export function computeGridFromCells(
  dna: GridStyleDNA,
  baseCells: Record<string, GridCell[]>,
  overrides: Record<string, GridCell[]>,
): GridComputation {
  const cells = applyOverrides(baseCells, overrides);
  const outlines: Record<string, GlyphPath> = {};
  for (const glyph of GRID_GLYPHS) {
    outlines[glyph] = cellsToPath(glyph, cells[glyph] ?? [], dna);
  }
  return { cells, outlines };
}

/**
 * Full recalculation (propagate + overrides + outlines) in one call. Used by
 * the worker fallback and the unit tests; the interactive path splits it so a
 * paint stroke never pays for propagation.
 */
export function computeGrid(
  dna: GridStyleDNA,
  overrides: Record<string, GridCell[]>,
): GridComputation {
  return computeGridFromCells(dna, propagateGrid(dna), overrides);
}
