import { useEffect, useMemo, useRef, useState } from "react";
import type { GlyphPath, GridStyleDNA, GridTopology, MergeMode } from "@vect3d/shared";
import { cellsToPath, extractDNA, propagate } from "@vect3d/grid-font-engine";
import { glyphPathToPolygons } from "@vect3d/geometry-engine";

/**
 * Grid Lab — Phase 2 demo. Edit the Style DNA, propagate it to A–Z + 0–9,
 * and see the whole alphabet re-render. "Extract DNA" measures a DNA from
 * the H + O seed glyphs (the same extraction the unit tests cover).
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

const DEFAULT_DNA: GridStyleDNA = {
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

const GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];
const TOPOLOGIES: GridTopology[] = ["square", "dot", "triangle"];

function drawOutline(
  ctx: CanvasRenderingContext2D,
  path: GlyphPath,
  x0: number,
  y0: number,
  size: number,
): void {
  const scale = size / 1000;
  ctx.beginPath();
  for (const poly of glyphPathToPolygons(path)) {
    poly.forEach(([x, y], i) => {
      const sx = x0 + x * scale;
      const sy = y0 + size - y * scale;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
  }
  ctx.fill("evenodd");
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm">
      {label}
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </label>
  );
}

export default function GridLab() {
  const [dna, setDna] = useState<GridStyleDNA>(DEFAULT_DNA);
  const [selected, setSelected] = useState("A");
  const [extracted, setExtracted] = useState<GridStyleDNA | null>(null);

  const cells = useMemo(() => propagate(dna), [dna]);
  const outlines = useMemo(() => {
    const out: Record<string, GlyphPath> = {};
    for (const glyph of GLYPHS) {
      out[glyph] = cellsToPath(glyph, cells[glyph], dna);
    }
    return out;
  }, [cells, dna]);

  const gridRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = gridRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const W = canvas.width;
    const cell = W / 6;
    const pad = 8;
    ctx.clearRect(0, 0, W, canvas.height);
    ctx.fillStyle = "#0f172a";
    GLYPHS.forEach((glyph, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x0 = col * cell + pad;
      const y0 = row * cell + pad;
      const size = cell - pad * 2;
      drawOutline(ctx, outlines[glyph], x0, y0, size);
      if (glyph === selected) {
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 2;
        ctx.strokeRect(col * cell + 2, row * cell + 2, cell - 4, cell - 4);
      }
    });
  }, [outlines, selected]);

  const detailRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = detailRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0f172a";
    drawOutline(ctx, outlines[selected], 20, 20, canvas.width - 40);
  }, [outlines, selected]);

  const onGridClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = gridRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const col = Math.floor(x / (canvas.width / 6));
    const row = Math.floor(y / (canvas.height / 6));
    const idx = row * 6 + col;
    if (idx >= 0 && idx < GLYPHS.length) setSelected(GLYPHS[idx]);
  };

  const onExtract = () => {
    const next = extractDNA([SEED_H, SEED_O]);
    setExtracted(next);
    setDna(next);
  };

  const set = (patch: Partial<GridStyleDNA>) => setDna((d) => ({ ...d, ...patch }));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <h1 className="text-2xl font-bold">Grid Lab — Phase 2</h1>
      <p className="text-sm text-slate-600 mt-1">
        Style DNA → A–Z + 0–9. Change the DNA and the whole alphabet re-renders; extract a DNA
        from the H + O seeds to see what the extractor measures.
      </p>
      <div className="flex flex-wrap gap-6 mt-6">
        <div>
          <canvas
            ref={gridRef}
            width={600}
            height={600}
            onClick={onGridClick}
            className="rounded-lg border bg-white shadow-sm cursor-pointer"
          />
          <p className="text-center text-sm mt-2">Click a glyph to inspect it</p>
          <canvas
            ref={detailRef}
            width={360}
            height={360}
            className="rounded-lg border bg-white shadow-sm mt-4"
          />
          <p className="text-center text-sm mt-2">
            {selected} — {cells[selected]?.length ?? 0} cells,{" "}
            {outlines[selected]?.subPaths.length ?? 0} outline subPaths
          </p>
        </div>
        <div className="w-72 space-y-4">
          <div>
            <p className="text-sm mb-1">Topology</p>
            <div className="flex flex-wrap gap-2">
              {TOPOLOGIES.map((t) => (
                <button
                  key={t}
                  onClick={() => set({ topology: t })}
                  className={`rounded border px-2 py-1 text-sm ${dna.topology === t ? "bg-slate-900 text-white" : "bg-white"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm mb-1">Merge mode</p>
            <div className="flex flex-wrap gap-2">
              {(["boolean", "discrete"] as MergeMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => set({ mergeMode: m })}
                  className={`rounded border px-2 py-1 text-sm ${dna.mergeMode === m ? "bg-slate-900 text-white" : "bg-white"}`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <Slider
            label={`Resolution (${dna.resolution} cells/em)`}
            value={dna.resolution}
            min={8}
            max={32}
            onChange={(v) => set({ resolution: v })}
          />
          <Slider
            label={`Cell gap (${dna.cellGap.toFixed(2)} cells)`}
            value={dna.cellGap}
            min={0}
            max={0.5}
            step={0.05}
            onChange={(v) => set({ cellGap: v })}
          />
          <Slider
            label={`Corner radius (${dna.cornerRadius.toFixed(2)})`}
            value={dna.cornerRadius}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => set({ cornerRadius: v })}
          />
          <Slider
            label={`Stem thickness (${dna.stemThickness.toFixed(1)} cells)`}
            value={dna.stemThickness}
            min={0.5}
            max={5}
            step={0.1}
            onChange={(v) => set({ stemThickness: v })}
          />
          <Slider
            label={`Crossbar height (${dna.crossbarHeight.toFixed(1)} cells)`}
            value={dna.crossbarHeight}
            min={0.5}
            max={5}
            step={0.1}
            onChange={(v) => set({ crossbarHeight: v })}
          />
          <button
            onClick={onExtract}
            className="rounded border bg-slate-900 text-white px-3 py-2 text-sm"
          >
            Extract DNA from H + O seeds
          </button>
          {extracted && (
            <p className="text-sm text-slate-600">
              Extracted: resolution {extracted.resolution}, stem{" "}
              {extracted.stemThickness.toFixed(1)} cells, crossbar{" "}
              {extracted.crossbarHeight.toFixed(1)} cells, {extracted.mergeMode} merge, cell gap{" "}
              {extracted.cellGap.toFixed(2)}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
