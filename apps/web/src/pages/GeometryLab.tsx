import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { GlyphPath, MaterialPresetId } from "@vect3d/shared";
import { parseUploadedFont } from "@vect3d/geometry-engine";
import { renderGlyph2D } from "../studio/canvas/render2D";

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

const PRESETS: MaterialPresetId[] = ["chrome", "liquidMetal", "glassPuff", "celShaded", "halftonePop"];

interface DrawOpts {
  depth: number;
  bevel: number;
  taper: number;
  azimuth: number;
  elevation: number;
  material: MaterialPresetId;
  wireframe: boolean;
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

interface TileProps {
  glyph: GlyphPath;
  material: MaterialPresetId;
  opts: Omit<DrawOpts, "wireframe">;
  label: string;
  wireframe?: boolean;
}

function Tile({ glyph, material, opts, label, wireframe = false }: TileProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) renderGlyph2D(ref.current, glyph, { ...opts, material, wireframe });
  }, [glyph, material, opts, wireframe]);
  return (
    <div className="rounded-lg border bg-white p-2">
      <canvas ref={ref} width={180} height={180} className="w-full" />
      <p className="text-center text-xs mt-1">{label}</p>
    </div>
  );
}

export default function GeometryLab() {
  const [glyphName, setGlyphName] = useState("O");
  const [uploaded, setUploaded] = useState<GlyphPath[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [depth, setDepth] = useState(80);
  const [bevel, setBevel] = useState(0);
  const [taper, setTaper] = useState(0);
  const [azimuth, setAzimuth] = useState(135);
  const [elevation, setElevation] = useState(45);
  const [material, setMaterial] = useState<MaterialPresetId>("chrome");

  const glyphs = useMemo(() => [...SAMPLE_GLYPHS, ...uploaded], [uploaded]);
  const glyph = glyphs.find((g) => g.glyph === glyphName) ?? SAMPLE_GLYPHS[0];
  const opts = useMemo(
    () => ({ depth, bevel, taper, azimuth, elevation, material }),
    [depth, bevel, taper, azimuth, elevation, material],
  );
  const mainRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (mainRef.current) renderGlyph2D(mainRef.current, glyph, { ...opts, wireframe: false });
  }, [glyph, opts]);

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
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <h1 className="text-2xl font-bold">Geometry Lab — Phase 1</h1>
      <p className="text-sm text-slate-600 mt-1">
        Extrusion, normals, boolean merge, upload and materials — the geometry engine, live.
      </p>
      <div className="flex flex-wrap gap-6 mt-6">
        <div>
          <canvas
            ref={mainRef}
            width={520}
            height={520}
            className="rounded-lg border bg-white shadow-sm"
          />
          <p className="text-center text-sm mt-2">
            Glyph {glyph.glyph} — {material}
          </p>
        </div>
        <div className="w-72 space-y-4">
          <label className="block text-sm">
            Glyph
            <select
              value={glyphName}
              onChange={(e) => setGlyphName(e.target.value)}
              className="mt-1 w-full rounded border px-2 py-1"
            >
              {glyphs.map((g) => (
                <option key={g.glyph} value={g.glyph}>
                  {g.glyph}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Upload a font (.ttf / .otf)
            <input type="file" accept=".ttf,.otf" onChange={onUpload} className="mt-1 block w-full text-sm" />
          </label>
          {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}
          <Slider label={`Extrusion depth (${depth})`} value={depth} min={0} max={200} onChange={setDepth} />
          <Slider label={`Bevel (${bevel})`} value={bevel} min={0} max={50} onChange={setBevel} />
          <Slider
            label={`Taper (${taper.toFixed(2)})`}
            value={taper}
            min={0}
            max={0.5}
            step={0.05}
            onChange={setTaper}
          />
          <Slider
            label={`Light azimuth (${azimuth}°)`}
            value={azimuth}
            min={0}
            max={360}
            onChange={setAzimuth}
          />
          <Slider
            label={`Light elevation (${elevation}°)`}
            value={elevation}
            min={0}
            max={90}
            onChange={setElevation}
          />
          <div>
            <p className="text-sm mb-1">Material</p>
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
        </div>
      </div>
      <h2 className="text-lg font-semibold mt-8 mb-3">All materials, same glyph</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-2xl">
        {PRESETS.map((p) => (
          <Tile key={p} glyph={glyph} material={p} opts={opts} label={p} />
        ))}
        <Tile glyph={glyph} material={material} opts={opts} label="wireframe" wireframe />
      </div>
    </div>
  );
}
