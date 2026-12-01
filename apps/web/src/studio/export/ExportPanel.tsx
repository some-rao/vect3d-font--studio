import { useMemo, useState } from "react";
import type { ExportFormat, GlyphPath, GridCell, GridStyleDNA, MaterialPresetId } from "@vect3d/shared";
import {
  ApiError,
  artifactUrl,
  createExport,
  createProject,
  updateProject,
} from "../../api/client";
import type { ApiExportJob, CreateProjectInput } from "../../api/client";
import type { StudioMode, StudioView } from "../store/useStudioStore";
import Button from "../../ui/Button";
import Panel from "../../ui/Panel";
import Badge from "../../ui/Badge";

const ALL_FORMATS: ExportFormat[] = [
  "ot-svg-otf",
  "colrv1-ttf",
  "colrv1-woff2",
  "svg-sprites",
  "png-sprites",
];

const FORMAT_LABELS: Record<ExportFormat, string> = {
  "ot-svg-otf": "OT-SVG .otf",
  "colrv1-ttf": "COLRv1 .ttf",
  "colrv1-woff2": "COLRv1 .woff2",
  "svg-sprites": "SVG sprite",
  "png-sprites": "PNG sprites",
};

function fmt(n: number): string {
  if (Number.isInteger(n)) return String(n);
  const s = n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" || s === "" ? "0" : s;
}

function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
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
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_.-]/g, "-") || "Vect3DFont";
}

function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    return err.status === 0
      ? "API not reachable — start it with bun run dev:api."
      : err.message;
  }
  return err instanceof Error ? err.message : "Something went wrong.";
}

/**
 * Export panel. Two independent paths:
 * - Download recipe.json + sprite.svg immediately (pure client-side).
 * - Save the project and compile real font binaries on the API.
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
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [job, setJob] = useState<ApiExportJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const glyphs = useMemo(() => {
    const out: Record<string, GlyphPath> = {};
    for (const [g, path] of Object.entries(outlines)) {
      if (path.subPaths.length > 0) out[g] = path;
    }
    return out;
  }, [outlines]);

  const safeName = sanitize(name.trim());
  const glyphCount = Object.keys(glyphs).length;

  const input: CreateProjectInput = {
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
  };

  const command =
    `.venv/bin/python workers/font-compiler/compile.py --input recipe.json ` +
    `--outDir exports/${safeName} --formats ${selected.join(",")}`;

  const toggle = (format: ExportFormat) => {
    setSelected((current) =>
      current.includes(format) ? current.filter((f) => f !== format) : [...current, format],
    );
    setJob(null);
  };

  const onDownloadRecipe = () => {
    const recipe = { name: safeName, glyphs };
    download("recipe.json", JSON.stringify(recipe, null, 2) + "\n", "application/json");
    if (selected.includes("svg-sprites")) {
      download("sprite.svg", buildSpriteSvg(glyphs), "image/svg+xml");
    }
    setNotice(
      `recipe.json${selected.includes("svg-sprites") ? " + sprite.svg" : ""} downloaded.`,
    );
    setError(null);
  };

  const ensureSaved = async (): Promise<string | null> => {
    setSaving(true);
    setError(null);
    try {
      const project = savedId ? await updateProject(savedId, input) : await createProject(input);
      setSavedId(project.id);
      return project.id;
    } catch (err) {
      setError(describeError(err));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const onSave = async () => {
    setNotice(null);
    const id = await ensureSaved();
    if (id) setNotice(`Project saved (${id}).`);
  };

  const onCompile = async () => {
    if (selected.length === 0) return;
    setCompiling(true);
    setError(null);
    setNotice(null);
    setJob(null);
    try {
      const id = await ensureSaved();
      if (!id) return;
      const next = await createExport(id, selected);
      setJob(next);
      if (next.status === "failed") setError(next.error ?? "Compilation failed.");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setCompiling(false);
    }
  };

  const busy = saving || compiling;

  return (
    <Panel
      title="Export"
      description="Download the recipe now, or compile real font binaries on the API."
      actions={<Badge tone="neutral">{glyphCount} glyphs</Badge>}
    >
      <div className="space-y-4">
        <label className="block text-sm">
          <span className="text-slate-600">Font name</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSavedId(null);
              setJob(null);
            }}
            className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900"
          />
        </label>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
            Formats
          </legend>
          <div className="grid grid-cols-2 gap-1.5">
            {ALL_FORMATS.map((format) => {
              const checked = selected.includes(format);
              return (
                <label
                  key={format}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition ${
                    checked
                      ? "border-slate-900 bg-slate-50 text-slate-900"
                      : "border-slate-200 bg-white text-slate-500"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(format)}
                    className="accent-slate-900"
                  />
                  <span className="truncate">{FORMAT_LABELS[format]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            onClick={onCompile}
            disabled={busy || selected.length === 0 || glyphCount === 0}
          >
            {compiling ? "Compiling…" : "Compile fonts"}
          </Button>
          <Button variant="secondary" onClick={onDownloadRecipe} disabled={glyphCount === 0}>
            Download recipe
          </Button>
          <Button variant="secondary" onClick={onSave} disabled={busy || glyphCount === 0}>
            {saving ? "Saving…" : savedId ? "Save changes" : "Save project"}
          </Button>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            {notice}
          </p>
        )}

        {job && job.status === "succeeded" && job.artifacts && job.artifacts.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Artifacts</p>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {job.artifacts.map((artifact) => (
                <li key={artifact.file} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-900">{artifact.file}</p>
                    <p className="text-[11px] text-slate-500">
                      {FORMAT_LABELS[artifact.format] ?? artifact.format} · {bytes(artifact.sizeBytes)}
                    </p>
                  </div>
                  <a
                    href={artifactUrl(job.id, artifact.file)}
                    download
                    className="shrink-0 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900"
                  >
                    Download
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <summary className="cursor-pointer text-xs font-medium text-slate-600">
            Compile locally with the CLI
          </summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all text-[11px] text-slate-600">
            {command}
          </pre>
        </details>
      </div>
    </Panel>
  );
}
