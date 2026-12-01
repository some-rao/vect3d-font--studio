import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { GlyphPath, MaterialPresetId } from "@vect3d/shared";
import { parseUploadedFont } from "@vect3d/geometry-engine";
import { renderGlyph2D } from "../studio/canvas/render2D";
import { useStudioStore } from "../studio/store/useStudioStore";
import LightOrb from "../studio/controls/LightOrb";
import PageHeader from "../ui/PageHeader";
import Panel from "../ui/Panel";
import Slider from "../ui/Slider";
import Segmented from "../ui/Segmented";
import Button from "../ui/Button";
import Badge from "../ui/Badge";

const SAMPLE_GLYPHS: GlyphPath[] = [
  {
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
          { type: "M", x: 350, y: 350 },
          { type: "L", x: 350, y: 650 },
          { type: "L", x: 650, y: 650 },
          { type: "L", x: 650, y: 350 },
          { type: "Z" },
        ],
      },
    ],
  },
  {
    glyph: "A",
    upem: 1000,
    subPaths: [
      {
        commands: [
          { type: "M", x: 100, y: 100 },
          { type: "L", x: 500, y: 900 },
          { type: "L", x: 900, y: 100 },
          { type: "Z" },
        ],
      },
    ],
  },
];

const PRESETS: MaterialPresetId[] = [
  "chrome",
  "liquidMetal",
  "glassPuff",
  "celShaded",
  "halftonePop",
];

interface DrawOpts {
  depth: number;
  bevel: number;
  taper: number;
  azimuth: number;
  elevation: number;
  material: MaterialPresetId;
  wireframe: boolean;
}

function Tile({
  glyph,
  material,
  opts,
  label,
  wireframe = false,
}: {
  glyph: GlyphPath;
  material: MaterialPresetId;
  opts: Omit<DrawOpts, "wireframe">;
  label: string;
  wireframe?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) renderGlyph2D(ref.current, glyph, { ...opts, material, wireframe });
  }, [glyph, material, opts, wireframe]);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-2">
      <canvas
        ref={ref}
        width={180}
        height={180}
        className="w-full rounded-md"
        aria-label={`${glyph.glyph} rendered with ${wireframe ? "wireframe" : material}`}
      />
      <p className="mt-1 text-center text-xs capitalize text-slate-600">
        {wireframe ? "Wireframe" : label}
      </p>
    </div>
  );
}

/**
 * Geometry Lab — Phase 1. Extrusion, normals, boolean merge, upload and
 * materials, live. The view/material state is shared with the Studio, so the
 * look you settle on here is the look the hero specimen uses.
 */
export default function GeometryLab({ onNavigate }: { onNavigate?: (tab: "studio") => void }) {
  const view = useStudioStore((s) => s.view);
  const material = useStudioStore((s) => s.material);
  const uploaded = useStudioStore((s) => s.uploaded);
  const uploadError = useStudioStore((s) => s.uploadError);
  const setView = useStudioStore((s) => s.setView);
  const setMaterial = useStudioStore((s) => s.setMaterial);
  const setUploaded = useStudioStore((s) => s.setUploaded);
  const setUploadError = useStudioStore((s) => s.setUploadError);

  const [glyphName, setGlyphName] = useState("O");
  const [wireframe, setWireframe] = useState(false);

  const glyphs = useMemo(() => {
    const byName = new Map<string, GlyphPath>();
    for (const g of SAMPLE_GLYPHS) byName.set(g.glyph, g);
    for (const g of uploaded) byName.set(g.glyph, g);
    return [...byName.values()];
  }, [uploaded]);

  const glyph = glyphs.find((g) => g.glyph === glyphName) ?? glyphs[0];
  const opts = useMemo(
    () => ({
      depth: view.extrusion,
      bevel: view.bevel,
      taper: view.taper,
      azimuth: view.azimuth,
      elevation: view.elevation,
      material,
    }),
    [view, material],
  );

  const mainRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (mainRef.current) renderGlyph2D(mainRef.current, glyph, { ...opts, wireframe });
  }, [glyph, opts, wireframe]);

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseUploadedFont(buf);
      if (parsed.length === 0) {
        setUploadError("No A–Z / 0–9 glyphs found in this font.");
        return;
      }
      setUploaded(parsed);
      setGlyphName(parsed[0].glyph);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not parse this font.");
    }
  };

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Phase 1 · Geometry Lab"
        title="Geometry Lab"
        description="Inspect extrusion, bevel, taper, lighting and every material preset on the same glyph. Changes here are shared with the Studio."
        actions={
          <>
            <Badge tone="active">{material}</Badge>
            {onNavigate && (
              <Button variant="secondary" onClick={() => onNavigate("studio")}>
                Open in Studio
              </Button>
            )}
          </>
        }
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Panel
            title="Preview"
            description={`Glyph ${glyph.glyph} · ${material}${wireframe ? " · wireframe" : ""}`}
          >
            <div className="flex flex-col items-center">
              <canvas
                ref={mainRef}
                width={520}
                height={520}
                className="rounded-lg border bg-white shadow-sm max-w-full h-auto"
                aria-label={`Large 2.5D preview of glyph ${glyph.glyph}`}
              />
            </div>
          </Panel>

          <Panel
            title="Materials"
            description="Every preset applied to the same glyph and view."
            actions={<Badge tone="neutral">{glyphs.length} glyphs</Badge>}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {PRESETS.map((preset) => (
                <Tile key={preset} glyph={glyph} material={preset} opts={opts} label={preset} />
              ))}
              <Tile glyph={glyph} material={material} opts={opts} label="wireframe" wireframe />
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Glyph" description="Choose what to inspect.">
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="text-slate-600">Glyph</span>
                <select
                  value={glyph.glyph}
                  onChange={(e) => setGlyphName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                >
                  {glyphs.map((g) => (
                    <option key={g.glyph} value={g.glyph}>
                      {g.glyph}
                    </option>
                  ))}
                </select>
              </label>
              <div className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
                <p className="text-xs text-slate-600">
                  Load a .ttf or .otf to inspect its glyphs here and in the Studio.
                </p>
                <input
                  type="file"
                  accept=".ttf,.otf"
                  onChange={onUpload}
                  aria-label="Upload a font"
                  className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-900 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-white"
                />
                {uploadError && (
                  <p role="alert" className="text-xs text-rose-600">
                    {uploadError}
                  </p>
                )}
              </div>
            </div>
          </Panel>

          <Panel title="Extrusion" description="Shared with the Studio hero specimen.">
            <div className="space-y-4">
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
              <Segmented
                label="Display"
                value={wireframe ? "wireframe" : "solid"}
                onChange={(mode) => setWireframe(mode === "wireframe")}
                options={[
                  { value: "solid", label: "Solid" },
                  { value: "wireframe", label: "Wireframe" },
                ]}
              />
            </div>
          </Panel>

          <Panel title="Light & material">
            <div className="space-y-4">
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
              <Slider
                label="Light azimuth"
                value={view.azimuth}
                min={0}
                max={360}
                onChange={(azimuth) => setView({ azimuth })}
                format={(v) => `${v}°`}
              />
              <Slider
                label="Light elevation"
                value={view.elevation}
                min={0}
                max={90}
                onChange={(elevation) => setView({ elevation })}
                format={(v) => `${v}°`}
              />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
