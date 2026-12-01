import { useEffect, useMemo, useRef, useState } from "react";
import type { GlyphPath, GridStyleDNA, GridTopology, MergeMode } from "@vect3d/shared";
import { extractDNA } from "@vect3d/grid-font-engine";
import { useStudioStore, DEFAULT_DNA } from "../studio/store/useStudioStore";
import { useGridComputation } from "../studio/hooks/useGridComputation";
import { drawGlyphOutline } from "../studio/canvas/render2D";
import AlphabetGrid from "../studio/controls/AlphabetGrid";
import PageHeader from "../ui/PageHeader";
import Panel from "../ui/Panel";
import Slider from "../ui/Slider";
import Segmented from "../ui/Segmented";
import Button from "../ui/Button";
import Badge from "../ui/Badge";

/**
 * Grid Lab — Phase 2. Edit the Style DNA, propagate it to A–Z + 0–9, and see
 * the whole alphabet re-render. The DNA is shared with the Studio, so an
 * experiment here carries straight into the main workspace.
 */

const SEED_H: GlyphPath = {
  glyph: "H",
  upem: 1000,
  subPaths: [
    {
      commands: [
        { type: "M", x: 100, y: 0 },
        { type: "L", x: 220, y: 0 },
        { type: "L", x: 220, y: 700 },
        { type: "L", x: 100, y: 700 },
        { type: "Z" },
      ],
    },
    {
      commands: [
        { type: "M", x: 580, y: 0 },
        { type: "L", x: 700, y: 0 },
        { type: "L", x: 700, y: 700 },
        { type: "L", x: 580, y: 700 },
        { type: "Z" },
      ],
    },
    {
      commands: [
        { type: "M", x: 100, y: 300 },
        { type: "L", x: 700, y: 300 },
        { type: "L", x: 700, y: 400 },
        { type: "L", x: 100, y: 400 },
        { type: "Z" },
      ],
    },
  ],
};

const SEED_O: GlyphPath = {
  glyph: "O",
  upem: 1000,
  subPaths: [
    {
      commands: [
        { type: "M", x: 100, y: 100 },
        { type: "L", x: 900, y: 100 },
        { type: "L", x: 900, y: 900 },
        { type: "L", x: 100, y: 900 },
        { type: "Z" },
      ],
    },
    {
      commands: [
        { type: "M", x: 300, y: 300 },
        { type: "L", x: 700, y: 300 },
        { type: "L", x: 700, y: 700 },
        { type: "L", x: 300, y: 700 },
        { type: "Z" },
      ],
    },
  ],
};

const TOPOLOGIES: Array<{ value: GridTopology; label: string }> = [
  { value: "square", label: "Square" },
  { value: "dot", label: "Dot" },
  { value: "triangle", label: "Triangle" },
];
const MERGE_MODES: Array<{ value: MergeMode; label: string }> = [
  { value: "boolean", label: "Boolean" },
  { value: "discrete", label: "Discrete" },
];

/** Flat single-glyph preview (no extrusion) for inspecting an outline. */
function FlatGlyph({ path, size = 260 }: { path: GlyphPath; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#0f172a";
    drawGlyphOutline(ctx, path, 12, 12, size - 24);
  }, [path, size]);
  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="rounded-lg border bg-white max-w-full h-auto"
      aria-label={`Flat outline of glyph ${path.glyph}`}
    />
  );
}

export default function GridLab({ onNavigate }: { onNavigate?: (tab: "studio") => void }) {
  const dna = useStudioStore((s) => s.dna);
  const setDNA = useStudioStore((s) => s.setDNA);
  const overrides = useStudioStore((s) => s.overrides);
  const selected = useStudioStore((s) => s.selectedGlyph);
  const selectGlyph = useStudioStore((s) => s.selectGlyph);
  const [extracted, setExtracted] = useState<GridStyleDNA | null>(null);

  const grid = useGridComputation(dna, overrides, true);
  const outlines = grid.outlines;
  const cells = grid.cells;

  const selectedOutline = useMemo(
    () => outlines[selected] ?? { glyph: selected, upem: 1000, subPaths: [] },
    [outlines, selected],
  );
  const editedCount = Object.keys(overrides).length;

  const onExtract = () => {
    const next = extractDNA([SEED_H, SEED_O]);
    setExtracted(next);
    setDNA(next);
  };

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Phase 2 · Grid Lab"
        title="Grid Lab"
        description="Tune the Style DNA and watch it propagate to A–Z + 0–9. This is the same DNA the Studio uses, so experiments carry straight into the workspace."
        actions={
          <>
            <span role="status" aria-live="polite">
              {grid.computing ? (
                <Badge tone="busy">Propagating…</Badge>
              ) : (
                <Badge tone="success">Ready</Badge>
              )}
            </span>
            {onNavigate && (
              <Button variant="secondary" onClick={() => onNavigate("studio")}>
                Open in Studio
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                setDNA(DEFAULT_DNA);
                setExtracted(null);
              }}
            >
              Reset DNA
            </Button>
          </>
        }
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Style DNA" description="Geometry rules shared by every glyph.">
            <div className="space-y-4">
              <Segmented
                label="Topology"
                value={dna.topology}
                onChange={(topology) => setDNA({ topology })}
                options={TOPOLOGIES}
              />
              <Segmented
                label="Merge"
                value={dna.mergeMode}
                onChange={(mergeMode) => setDNA({ mergeMode })}
                options={MERGE_MODES}
              />
              <Slider
                label="Resolution"
                value={dna.resolution}
                min={8}
                max={32}
                onChange={(resolution) => setDNA({ resolution })}
                format={(v) => `${v} cells/em`}
              />
              <Slider
                label="Cell gap"
                value={dna.cellGap}
                min={0}
                max={0.5}
                step={0.05}
                onChange={(cellGap) => setDNA({ cellGap })}
                format={(v) => v.toFixed(2)}
              />
              <Slider
                label="Corner radius"
                value={dna.cornerRadius}
                min={0}
                max={1}
                step={0.05}
                onChange={(cornerRadius) => setDNA({ cornerRadius })}
                format={(v) => v.toFixed(2)}
              />
              <Slider
                label="Stem thickness"
                value={dna.stemThickness}
                min={0.5}
                max={5}
                step={0.1}
                onChange={(stemThickness) => setDNA({ stemThickness })}
                format={(v) => `${v.toFixed(1)} cells`}
              />
              <Slider
                label="Crossbar height"
                value={dna.crossbarHeight}
                min={0.5}
                max={5}
                step={0.1}
                onChange={(crossbarHeight) => setDNA({ crossbarHeight })}
                format={(v) => `${v.toFixed(1)} cells`}
              />
            </div>
          </Panel>

          <Panel
            title="Extract DNA"
            description="Measure a DNA from the built-in H + O seed outlines."
          >
            <Button variant="primary" className="w-full" onClick={onExtract}>
              Extract from H + O seeds
            </Button>
            {extracted && (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Resolution</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {extracted.resolution}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Merge</dt>
                  <dd className="mt-0.5 font-medium capitalize text-slate-900">
                    {extracted.mergeMode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Stem</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {extracted.stemThickness.toFixed(1)} cells
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Crossbar</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {extracted.crossbarHeight.toFixed(1)} cells
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Cell gap</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {extracted.cellGap.toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Topology</dt>
                  <dd className="mt-0.5 font-medium capitalize text-slate-900">
                    {extracted.topology}
                  </dd>
                </div>
              </dl>
            )}
          </Panel>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Panel
            title="Alphabet"
            description="Propagation result for A–Z + 0–9. Click a glyph to inspect it."
            actions={<Badge tone="neutral">36 glyphs</Badge>}
          >
            <div className="flex justify-center">
              <AlphabetGrid outlines={outlines} selected={selected} onSelect={selectGlyph} />
            </div>
          </Panel>

          <div className="space-y-6">
            <Panel title={`Glyph ${selected}`} description="Flat outline (no 2.5D).">
              <div className="flex justify-center">
                <FlatGlyph path={selectedOutline} />
              </div>
            </Panel>
            <Panel title="Propagation" description="What the current DNA produced.">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Cells</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {cells[selected]?.length ?? 0}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Sub-paths</dt>
                  <dd className="mt-0.5 tabular-nums font-medium text-slate-900">
                    {selectedOutline.subPaths.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Topology</dt>
                  <dd className="mt-0.5 font-medium capitalize text-slate-900">{dna.topology}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Painted</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {editedCount === 0
                      ? "None"
                      : `${editedCount} glyph${editedCount === 1 ? "" : "s"}`}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-slate-500">
                Painted glyphs keep their overrides; reset a glyph in the Studio to return it to the
                DNA.
              </p>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
