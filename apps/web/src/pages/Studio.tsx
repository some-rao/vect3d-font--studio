import { useMemo } from "react";
import type { GlyphPath, GridCell } from "@vect3d/shared";
import { useStudioStore } from "../studio/store/useStudioStore";
import { useGridComputation } from "../studio/hooks/useGridComputation";
import LeftControlPanel from "../studio/controls/LeftControlPanel";
import HeroSpecimen from "../studio/controls/HeroSpecimen";
import AlphabetGrid from "../studio/controls/AlphabetGrid";
import ExportPanel from "../studio/export/ExportPanel";
import GridBuilderCanvas from "../studio/gridEditor/GridBuilderCanvas";
import PageHeader from "../ui/PageHeader";
import Panel from "../ui/Panel";
import Badge from "../ui/Badge";
import Button from "../ui/Button";

/**
 * Studio — the main workspace. Controls live in a sticky sidebar; the center
 * column is the selected glyph (specimen + grid builder); the right column is
 * the alphabet, selection details and export.
 */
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
  const clearOverride = useStudioStore((s) => s.clearOverride);
  const setMode = useStudioStore((s) => s.setMode);

  // DNA changes propagate in the worker; painted overrides apply instantly.
  const grid = useGridComputation(dna, overrides, mode === "grid");
  const effectiveCells: Record<string, GridCell[]> = grid.cells;
  const gridDna = grid.dna;

  // Grid mode uses the propagated outlines; upload mode uses the font's.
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
  const edited = Boolean(overrides[selectedGlyph]);
  const label =
    mode === "grid"
      ? `${selectedCells.length} cells · ${outline.subPaths.length} outline subPaths`
      : `${outline.subPaths.length} outline subPaths`;
  const hasSource = mode === "grid" || uploaded.length > 0;

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Phase 3 · Studio"
        title="Studio"
        description="Build a grid font or load one, paint individual glyphs, and preview the 2.5D result. The whole alphabet follows your DNA."
        actions={
          <>
            <span role="status" aria-live="polite">
              {grid.computing ? (
                <Badge tone="busy">Recomputing alphabet…</Badge>
              ) : (
                <Badge tone="success">Ready</Badge>
              )}
            </span>
            <Badge tone="active">{mode === "grid" ? "Grid font" : "Uploaded font"}</Badge>
          </>
        }
      />

      <div className="mt-6 grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-[84px] lg:self-start">
          <LeftControlPanel />
        </aside>

        <div className="grid gap-5 min-[1400px]:grid-cols-[minmax(0,1fr)_512px]">
          <div className="space-y-6">
            <Panel
              title="Specimen"
              description={
                hasSource
                  ? `Selected glyph ${selectedGlyph} · ${material}`
                  : "Load a font to preview its glyphs."
              }
            >
              {hasSource ? (
                <HeroSpecimen glyph={outline} view={view} material={material} label={label} />
              ) : (
                <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <p className="text-sm font-medium text-slate-900">No font loaded yet</p>
                  <p className="max-w-sm text-sm text-slate-600">
                    Upload a .ttf or .otf in the Source panel to preview its glyphs, or switch back
                    to Grid font to keep building.
                  </p>
                  <Button onClick={() => setMode("grid")}>Back to grid font</Button>
                </div>
              )}
            </Panel>

            {mode === "grid" && (
              <Panel
                title="Grid builder"
                description="Click a cell to paint it, drag to draw a stroke. Painting affects only this glyph."
                actions={
                  <>
                    <Badge tone={edited ? "active" : "neutral"}>
                      {edited ? "Edited" : "Following DNA"}
                    </Badge>
                    <Badge tone="neutral">{selectedCells.length} cells</Badge>
                    {edited && (
                      <Button variant="ghost" onClick={() => clearOverride(selectedGlyph)}>
                        Reset glyph
                      </Button>
                    )}
                  </>
                }
              >
                <div className="flex flex-col items-center gap-3">
                  <GridBuilderCanvas
                    glyph={selectedGlyph}
                    cells={selectedCells}
                    dna={gridDna}
                    onCellsChange={(cells) => setOverride(selectedGlyph, cells)}
                  />
                  <p className="text-center text-xs text-slate-500">
                    {edited
                      ? `${selectedGlyph} is hand-painted. Reset glyph returns it to the DNA.`
                      : "Cells come from the DNA. Paint to override this glyph only."}
                  </p>
                </div>
              </Panel>
            )}
          </div>

          <div className="space-y-6">
            <Panel
              title="Alphabet"
              description="Click a glyph to select it."
              actions={<Badge tone="neutral">{selectedGlyph}</Badge>}
            >
              <div className="flex justify-center">
                <AlphabetGrid outlines={outlines} selected={selectedGlyph} onSelect={selectGlyph} />
              </div>
            </Panel>

            <Panel title="Selection" description={`Glyph ${selectedGlyph}`}>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Cells</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {mode === "grid" ? selectedCells.length : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Sub-paths</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {outline.subPaths.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Source</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {mode === "grid" ? "Grid DNA" : "Uploaded font"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Override</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{edited ? "Painted" : "None"}</dd>
                </div>
              </dl>
            </Panel>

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
    </div>
  );
}
