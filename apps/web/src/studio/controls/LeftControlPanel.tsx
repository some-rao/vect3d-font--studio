import type { ChangeEvent } from "react";
import type { GridTopology, MaterialPresetId, MergeMode } from "@vect3d/shared";
import { parseUploadedFont } from "@vect3d/geometry-engine";
import { useStudioStore } from "../store/useStudioStore";
import LightOrb from "./LightOrb";
import ExtrusionJoystick from "./ExtrusionJoystick";

const TOPOLOGIES: GridTopology[] = ["square", "dot", "triangle"];
const PRESETS: MaterialPresetId[] = ["chrome", "liquidMetal", "glassPuff", "celShaded", "halftonePop"];

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  disabled?: boolean;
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
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </label>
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
    <div className="w-72 space-y-5">
      <div>
        <p className="text-sm font-semibold mb-1">Mode</p>
        <div className="flex gap-2">
          {(["grid", "upload"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded border px-3 py-1 text-sm ${mode === m ? "bg-slate-900 text-white" : "bg-white"}`}
            >
              {m === "grid" ? "Grid font" : "Upload font"}
            </button>
          ))}
        </div>
      </div>

      {mode === "upload" && (
        <label className="block text-sm">
          Upload a font (.ttf / .otf)
          <input type="file" accept=".ttf,.otf" onChange={onUpload} className="mt-1 block w-full text-sm" />
        </label>
      )}
      {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}

      <div>
        <p className="text-sm font-semibold mb-1">Grid style</p>
        <div className="flex flex-wrap gap-2 mb-2">
          {TOPOLOGIES.map((t) => (
            <button
              key={t}
              disabled={mode !== "grid"}
              onClick={() => setDNA({ topology: t })}
              className={`rounded border px-2 py-1 text-sm ${dna.topology === t ? "bg-slate-900 text-white" : "bg-white"} disabled:opacity-40`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mb-2">
          {(["boolean", "discrete"] as MergeMode[]).map((m) => (
            <button
              key={m}
              disabled={mode !== "grid"}
              onClick={() => setDNA({ mergeMode: m })}
              className={`rounded border px-2 py-1 text-sm ${dna.mergeMode === m ? "bg-slate-900 text-white" : "bg-white"} disabled:opacity-40`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="space-y-3">
          <Slider
            label={`Resolution (${dna.resolution} cells/em)`}
            value={dna.resolution}
            min={8}
            max={32}
            disabled={mode !== "grid"}
            onChange={(v) => setDNA({ resolution: v })}
          />
          <Slider
            label={`Cell gap (${dna.cellGap.toFixed(2)})`}
            value={dna.cellGap}
            min={0}
            max={0.5}
            step={0.05}
            disabled={mode !== "grid"}
            onChange={(v) => setDNA({ cellGap: v })}
          />
          <Slider
            label={`Corner radius (${dna.cornerRadius.toFixed(2)})`}
            value={dna.cornerRadius}
            min={0}
            max={1}
            step={0.05}
            disabled={mode !== "grid"}
            onChange={(v) => setDNA({ cornerRadius: v })}
          />
          <Slider
            label={`Stem thickness (${dna.stemThickness.toFixed(1)})`}
            value={dna.stemThickness}
            min={0.5}
            max={5}
            step={0.1}
            disabled={mode !== "grid"}
            onChange={(v) => setDNA({ stemThickness: v })}
          />
          <Slider
            label={`Crossbar height (${dna.crossbarHeight.toFixed(1)})`}
            value={dna.crossbarHeight}
            min={0.5}
            max={5}
            step={0.1}
            disabled={mode !== "grid"}
            onChange={(v) => setDNA({ crossbarHeight: v })}
          />
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold mb-1">2.5D</p>
        <div className="space-y-3">
          <Slider
            label={`Extrusion depth (${view.extrusion})`}
            value={view.extrusion}
            min={0}
            max={200}
            onChange={(v) => setView({ extrusion: v })}
          />
          <Slider
            label={`Bevel (${view.bevel})`}
            value={view.bevel}
            min={0}
            max={50}
            onChange={(v) => setView({ bevel: v })}
          />
          <Slider
            label={`Taper (${view.taper.toFixed(2)})`}
            value={view.taper}
            min={0}
            max={0.5}
            step={0.05}
            onChange={(v) => setView({ taper: v })}
          />
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold mb-1">Material</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              onClick={() => setMaterial(p)}
              className={`rounded border px-2 py-1 text-sm ${material === p ? "bg-slate-900 text-white" : "bg-white"}`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <LightOrb />
      <ExtrusionJoystick />

      <button
        onClick={reset}
        className="rounded border bg-white px-3 py-1 text-sm text-slate-600"
      >
        Reset studio
      </button>
    </div>
  );
}
