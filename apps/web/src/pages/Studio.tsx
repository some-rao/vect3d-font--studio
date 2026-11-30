import { useMemo } from "react";
import type { GlyphPath, GridCell } from "@vect3d/shared";
import { useStudioStore } from "../studio/store/useStudioStore";
import { useGridComputation } from "../studio/hooks/useGridComputation";
import LeftControlPanel from "../studio/controls/LeftControlPanel";
import HeroSpecimen from "../studio/controls/HeroSpecimen";
import AlphabetGrid from "../studio/controls/AlphabetGrid";
import ExportPanel from "../studio/export/ExportPanel";
import GridBuilderCanvas from "../studio/gridEditor/GridBuilderCanvas";

/** Studio — Phase 3. Assembles the control panel, hero specimen, grid builder and alphabet grid. */
export default function Studio() {
  const mode = useStudioStore((s) => s.mode);
  const dna = useStudioStore((s) => s.dna);
  const view = useStudioStore((s) => s.view);
  const material = useStudioStore((s) => s.material);
  const selectedGlyph = useStudioStore((s) => s.selectedGlyph);
  const overrides = useStudioStore((s) => s.overrides);
  const uploaded = useStudioStore((s) => s.uploaded);
  const selectGlyph = useStudioStore((s) => s.selectGlyph);
  const setOverride = useStudioStore((s) => s.setOverride);

  // Grid recalculation is debounced (200ms) and offloaded to a Web Worker
  // (Phase 6); upload mode skips it entirely and uses the font's glyphs.
  const grid = useGridComputation(dna, overrides, mode === "grid");
  const effectiveCells: Record<string, GridCell[]> = grid.cells;

  // Outlines: grid mode comes from the worker computation; upload mode uses
  // the font's glyphs.
  const outlines: Record<string, GlyphPath> = useMemo(() => {
    if (mode === "upload") {
      const out: Record<string, GlyphPath> = {};
      for (const g of uploaded) out[g.glyph] = g;
      return out;
    }
    return grid.outlines;
  }, [mode, uploaded, grid.outlines]);

  const outline: GlyphPath = outlines[selectedGlyph] ?? {
    glyph: selectedGlyph,
    upem: 1000,
    subPaths: [],
  };
  const selectedCells = effectiveCells[selectedGlyph] ?? [];
  const label =
    mode === "grid"
      ? `${selectedCells.length} cells, ${outline.subPaths.length} outline subPaths${overrides[selectedGlyph] ? " (edited)" : ""}`
      : `${outline.subPaths.length} outline subPaths`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <h1 className="text-2xl font-bold">Studio — Phase 3</h1>
      <p className="text-sm text-slate-600 mt-1">
        Build a grid font or upload a font, tune the 2.5D view, paint cells — the whole alphabet
        follows.
        {grid.computing && <span className="text-slate-400"> computing…</span>}
      </p>
      <div className="flex flex-wrap gap-6 mt-6">
        <LeftControlPanel />
        <div>
          <HeroSpecimen glyph={outline} view={view} material={material} label={label} />
          {mode === "grid" && (
            <div className="mt-6">
              <p className="text-sm font-semibold mb-2">
                Grid builder — {selectedGlyph}: click to paint, drag to draw
              </p>
              <GridBuilderCanvas
                glyph={selectedGlyph}
                cells={selectedCells}
                dna={dna}
                onCellsChange={(cells) => setOverride(selectedGlyph, cells)}
              />
              {overrides[selectedGlyph] && (
                <p className="text-sm text-slate-600 mt-2">
                  Painted override active for {selectedGlyph} — Reset studio clears it.
                </p>
              )}
            </div>
          )}
        </div>
        <div>
          <p className="text-sm font-semibold mb-2">Alphabet — click a glyph to select it</p>
          <AlphabetGrid outlines={outlines} selected={selectedGlyph} onSelect={selectGlyph} />
          <ExportPanel
            outlines={outlines}
            mode={mode}
            dna={dna}
            view={view}
            material={material}
            overrides={overrides}
          />
        </div>
      </div>
    </div>
  );
}
