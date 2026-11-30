import { useMemo, useState } from "react";
import type { ExportFormat, GlyphPath, GridCell, GridStyleDNA, MaterialPresetId } from "@vect3d/shared";
import { ApiError, createProject } from "../../api/client";
import type { StudioMode, StudioView } from "../store/useStudioStore";

const ALL_FORMATS: ExportFormat[] = [
  "ot-svg-otf",
  "colrv1-ttf",
  "colrv1-woff2",
  "svg-sprites",
  "png-sprites",
];

function fmt(n: number): string {
  if (Number.isInteger(n)) return String(n);
  const s = n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" || s === "" ? "0" : s;
}

/** SVG path data for one glyph (y-flip: font y-up -> SVG y-down). */
function glyphPathD(glyph: GlyphPath): string {
  const parts: string[] = [];
  for (const sp of glyph.subPaths) {
    for (const cmd of sp.commands) {
      if (cmd.type === "M" || cmd.type === "L") {
        parts.push(`${cmd.type}${fmt(cmd.x)} ${fmt(1000 - cmd.y)}`);
      } else if (cmd.type === "Q") {
        parts.push(`Q${fmt(cmd.cx)} ${fmt(1000 - cmd.cy)} ${fmt(cmd.x)} ${fmt(1000 - cmd.y)}`);
      } else if (cmd.type === "C") {
        parts.push(
          `C${fmt(cmd.c1x)} ${fmt(1000 - cmd.c1y)} ${fmt(cmd.c2x)} ${fmt(1000 - cmd.c2y)} ` +
            `${fmt(cmd.x)} ${fmt(1000 - cmd.y)}`,
        );
      } else if (cmd.type === "Z") {
        parts.push("Z");
      }
    }
  }
  return parts.join(" ");
}

function buildSpriteSvg(glyphs: Record<string, GlyphPath>): string {
  const lines = ['<svg xmlns="http://www.w3.org/2000/svg">'];
  for (const g of Object.keys(glyphs).sort()) {
    lines.push(
      `<symbol id="glyph-${g}" viewBox="0 0 1000 1000">` +
        `<path d="${glyphPathD(glyphs[g])}" fill="#111827" fill-rule="evenodd"/></symbol>`,
    );
  }
  lines.push("</svg>");
  return lines.join("\n") + "\n";
}

function download(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_.-]/g, "-") || "Vect3DFont";
}

/**
 * Export panel — pick formats, download recipe.json + the SVG sprite
 * immediately (pure client-side), and get the exact CLI command that
 * produces the font files via workers/font-compiler/compile.py.
 * "Save project to API" persists the full recipe to the Phase 5 API.
 */
export default function ExportPanel({
  outlines,
  mode,
  dna,
  view,
  material,
  overrides,
}: {
  outlines: Record<string, GlyphPath>;
  mode: StudioMode;
  dna: GridStyleDNA;
  view: StudioView;
  material: MaterialPresetId;
  overrides: Record<string, GridCell[]>;
}) {
  const [name, setName] = useState("Vect3DFont");
  const [selected, setSelected] = useState<ExportFormat[]>([...ALL_FORMATS]);
  const [exported, setExported] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const glyphs = useMemo(() => {
    const out: Record<string, GlyphPath> = {};
    for (const [g, path] of Object.entries(outlines)) {
      if (path.subPaths.length > 0) out[g] = path;
    }
    return out;
  }, [outlines]);

  const safeName = sanitize(name.trim());
  const command =
    `.venv/bin/python workers/font-compiler/compile.py --input recipe.json ` +
    `--outDir exports/${safeName} --formats ${selected.join(",")}`;

  const toggle = (f: ExportFormat) => {
    setSelected((s) => (s.includes(f) ? s.filter((x) => x !== f) : [...s, f]));
    setExported(false);
  };

  const onExport = () => {
    const recipe = { name: safeName, glyphs };
    download("recipe.json", JSON.stringify(recipe, null, 2) + "\n", "application/json");
    if (selected.includes("svg-sprites")) {
      download("sprite.svg", buildSpriteSvg(glyphs), "image/svg+xml");
    }
    setExported(true);
  };

  const onSave = async () => {
    setSaving(true);
    setSavedId(null);
    setSaveError(null);
    try {
      const project = await createProject({
        name: safeName,
        mode,
        gridStyle: mode === "grid" ? dna : null,
        glyphs,
        glyphOverrides: mode === "grid" ? overrides : {},
        two5D: {
          extrusion: view.extrusion,
          bevelDepth: view.bevel,
          perspectiveTaper: view.taper,
        },
        lighting: { azimuthDeg: view.azimuth, elevationDeg: view.elevation },
        materials: { preset: material, params: {} },
        exportFormats: selected,
      });
      setSavedId(project.id);
    } catch (err) {
      setSaveError(
        err instanceof ApiError && err.status === 0
          ? "API not running — start it with bun run dev:api"
          : err instanceof Error
            ? err.message
            : "Could not save the project.",
      );
    } finally {
      setSaving(false);
    }
  };

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable (non-secure context) — the command is selectable text.
    }
  };

  return (
    <div className="rounded-lg border bg-white shadow-sm p-4 mt-6">
      <p className="text-sm font-semibold mb-2">Export — Phase 4</p>
      <label className="block text-sm mb-3">
        Font name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded border px-2 py-1"
        />
      </label>
      <div className="space-y-1 mb-3">
        {ALL_FORMATS.map((f) => (
          <label key={f} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(f)}
              onChange={() => toggle(f)}
            />
            {f}
            {f === "svg-sprites" && <span className="text-slate-500">(downloads now)</span>}
          </label>
        ))}
      </div>
      <button
        onClick={onExport}
        disabled={selected.length === 0 || Object.keys(glyphs).length === 0}
        className="rounded border bg-slate-900 text-white px-3 py-2 text-sm disabled:opacity-40"
      >
        Export
      </button>
      <button
        onClick={onSave}
        disabled={saving || Object.keys(glyphs).length === 0}
        className="ml-2 rounded border bg-white px-3 py-2 text-sm disabled:opacity-40"
      >
        {saving ? "Saving…" : "Save project to API"}
      </button>
      {savedId && <p className="text-sm text-green-700 mt-2">Saved — project id {savedId}</p>}
      {saveError && <p className="text-sm text-red-600 mt-2">{saveError}</p>}
      {exported && (
        <div className="mt-3">
          <p className="text-sm text-slate-600">
            recipe.json{selected.includes("svg-sprites") ? " + sprite.svg" : ""} downloaded.
            Run this from the repo root for the font files:
          </p>
          <pre className="mt-2 overflow-x-auto rounded bg-slate-100 p-2 text-xs whitespace-pre-wrap break-all">
            {command}
          </pre>
          <button onClick={onCopy} className="mt-2 rounded border bg-white px-2 py-1 text-sm">
            {copied ? "Copied" : "Copy command"}
          </button>
        </div>
      )}
    </div>
  );
}
