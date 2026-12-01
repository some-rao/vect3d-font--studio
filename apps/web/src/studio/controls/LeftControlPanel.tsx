import type { ChangeEvent, ReactNode } from "react";
import type { GridTopology, MaterialPresetId, MergeMode } from "@vect3d/shared";
import { parseUploadedFont } from "@vect3d/geometry-engine";
import { useStudioStore } from "../store/useStudioStore";
import Segmented from "../../ui/Segmented";
import Slider from "../../ui/Slider";
import Button from "../../ui/Button";
import LightOrb from "./LightOrb";
import ExtrusionJoystick from "./ExtrusionJoystick";

const TOPOLOGIES: Array<{ value: GridTopology; label: string }> = [
  { value: "square", label: "Square" },
  { value: "dot", label: "Dot" },
  { value: "triangle", label: "Triangle" },
];
const MERGE_MODES: Array<{ value: MergeMode; label: string }> = [
  { value: "boolean", label: "Boolean" },
  { value: "discrete", label: "Discrete" },
];
const PRESETS: MaterialPresetId[] = [
  "chrome",
  "liquidMetal",
  "glassPuff",
  "celShaded",
  "halftonePop",
];

/** Collapsible control section inside the Studio sidebar. */
function Section({
  title,
  hint,
  children,
  defaultOpen = true,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="group border-b border-slate-100 last:border-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
        <span>
          {title}
          {hint && <span className="ml-2 text-xs font-normal text-slate-400">{hint}</span>}
        </span>
        <span className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <div className="space-y-3 px-4 pb-4">{children}</div>
    </details>
  );
}

export default function LeftControlPanel() {
  const mode = useStudioStore((s) => s.mode);
  const dna = useStudioStore((s) => s.dna);
  const view = useStudioStore((s) => s.view);
  const material = useStudioStore((s) => s.material);
  const uploadError = useStudioStore((s) => s.uploadError);
  const setMode = useStudioStore((s) => s.setMode);
  const setDNA = useStudioStore((s) => s.setDNA);
  const setView = useStudioStore((s) => s.setView);
  const setMaterial = useStudioStore((s) => s.setMaterial);
  const setUploaded = useStudioStore((s) => s.setUploaded);
  const setUploadError = useStudioStore((s) => s.setUploadError);
  const reset = useStudioStore((s) => s.reset);

  const gridDisabled = mode !== "grid";

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseUploadedFont(buf);
      if (parsed.length === 0) {
        setUploadError("No A–Z / 0–9 glyphs found in this font.");
        return;
      }
      setUploaded(parsed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not parse this font.");
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Controls</h2>
        <p className="mt-0.5 text-xs text-slate-500">Everything the current glyph depends on.</p>
      </div>

      <Section title="Source">
        <Segmented
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "grid", label: "Grid font" },
            { value: "upload", label: "Upload font" },
          ]}
        />
        {mode === "upload" && (
          <div className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
            <p className="text-xs text-slate-600">
              Load a .ttf or .otf. Its A–Z and 0–9 outlines become the studio source.
            </p>
            <input
              type="file"
              accept=".ttf,.otf"
              onChange={onUpload}
              aria-label="Upload a font"
              className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-900 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-white"
            />
          </div>
        )}
        {uploadError && (
          <p role="alert" className="text-xs text-rose-600">
            {uploadError}
          </p>
        )}
      </Section>

      <Section title="Grid style" hint="DNA">
        <Segmented
          label="Topology"
          value={dna.topology}
          onChange={(topology) => setDNA({ topology })}
          options={TOPOLOGIES}
          disabled={gridDisabled}
        />
        <Segmented
          label="Merge"
          value={dna.mergeMode}
          onChange={(mergeMode) => setDNA({ mergeMode })}
          options={MERGE_MODES}
          disabled={gridDisabled}
        />
        <Slider
          label="Resolution"
          value={dna.resolution}
          min={8}
          max={32}
          disabled={gridDisabled}
          onChange={(resolution) => setDNA({ resolution })}
          format={(v) => `${v} cells/em`}
        />
        <Slider
          label="Cell gap"
          value={dna.cellGap}
          min={0}
          max={0.5}
          step={0.05}
          disabled={gridDisabled}
          onChange={(cellGap) => setDNA({ cellGap })}
          format={(v) => v.toFixed(2)}
        />
        <Slider
          label="Corner radius"
          value={dna.cornerRadius}
          min={0}
          max={1}
          step={0.05}
          disabled={gridDisabled}
          onChange={(cornerRadius) => setDNA({ cornerRadius })}
          format={(v) => v.toFixed(2)}
        />
        <Slider
          label="Stem thickness"
          value={dna.stemThickness}
          min={0.5}
          max={5}
          step={0.1}
          disabled={gridDisabled}
          onChange={(stemThickness) => setDNA({ stemThickness })}
          format={(v) => `${v.toFixed(1)} cells`}
        />
        <Slider
          label="Crossbar height"
          value={dna.crossbarHeight}
          min={0.5}
          max={5}
          step={0.1}
          disabled={gridDisabled}
          onChange={(crossbarHeight) => setDNA({ crossbarHeight })}
          format={(v) => `${v.toFixed(1)} cells`}
        />
        {gridDisabled && (
          <p className="text-xs text-slate-500">Switch to Grid font to edit the DNA.</p>
        )}
      </Section>

      <Section title="2.5D view" hint="preview" defaultOpen={false}>
        <Slider
          label="Extrusion depth"
          value={view.extrusion}
          min={0}
          max={200}
          onChange={(extrusion) => setView({ extrusion })}
        />
        <Slider
          label="Bevel"
          value={view.bevel}
          min={0}
          max={50}
          onChange={(bevel) => setView({ bevel })}
        />
        <Slider
          label="Perspective taper"
          value={view.taper}
          min={0}
          max={0.5}
          step={0.05}
          onChange={(taper) => setView({ taper })}
          format={(v) => v.toFixed(2)}
        />
        <ExtrusionJoystick />
      </Section>

      <Section title="Material & light" defaultOpen={false}>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={material === preset}
              onClick={() => setMaterial(preset)}
              className={`rounded-lg border px-2 py-1.5 text-xs font-medium capitalize transition ${
                material === preset
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
        <LightOrb />
      </Section>

      <div className="px-4 py-3">
        <Button variant="ghost" className="w-full justify-start" onClick={reset}>
          Reset studio
        </Button>
      </div>
    </div>
  );
}
