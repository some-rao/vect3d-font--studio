import { access, constants, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ExportFormat, GlyphPath } from "@vect3d/shared";

/** Minimal recipe shape the compiler needs (a full FontRecipe is assignable). */
export interface ExportRecipeInput {
  name: string;
  glyphs: Record<string, GlyphPath>;
}

export interface ExportArtifact {
  format: ExportFormat;
  fileName: string;
  sizeBytes: number;
  sha256: string;
}

export interface ExportResult {
  artifacts: ExportArtifact[];
}

export interface RunExportOptions {
  recipe: ExportRecipeInput;
  formats: ExportFormat[];
  python?: string;
  timeoutMs?: number;
  /**
   * Where to write the artifacts. When omitted they go to a subdir of the
   * temp dir and are deleted with it (metadata-only return). Pass a real
   * directory when you want to keep the files (e.g. the CLI script).
   */
  outDir?: string;
}

const COMPILE_PY = resolve(import.meta.dir, "../../../../../workers/font-compiler/compile.py");
const PROJECT_ROOT = resolve(import.meta.dir, "../../../../..");
const VENV_PYTHON = join(
  PROJECT_ROOT,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const DEFAULT_TIMEOUT_MS = 30_000;

async function resolvePython(explicit?: string): Promise<string> {
  if (explicit) return explicit;
  if (process.env.VECT3D_PYTHON) return process.env.VECT3D_PYTHON;
  try {
    await access(VENV_PYTHON, constants.X_OK);
    return VENV_PYTHON;
  } catch {
    return process.platform === "win32" ? "python" : "python3";
  }
}

/**
 * Run the font compiler (workers/font-compiler/compile.py) as a subprocess.
 *
 * Security (PLAN.md §6.8): strict argv array, no shell (Bun.spawn execs
 * directly by default), UUID temp dir under os.tmpdir(), timeout that kills
 * the process, try/finally cleanup.
 */
export async function runExport(opts: RunExportOptions): Promise<ExportResult> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const python = await resolvePython(opts.python);
  const tmpDir = join(tmpdir(), `vect3d-export-${crypto.randomUUID()}`);
  await mkdir(tmpDir, { recursive: true });
  try {
    const inputPath = join(tmpDir, "recipe.json");
    await writeFile(inputPath, JSON.stringify(opts.recipe), "utf-8");
    const outDir = opts.outDir ?? join(tmpDir, "out");
    await mkdir(outDir, { recursive: true });
    const argv = [
      python,
      COMPILE_PY,
      "--input",
      inputPath,
      "--outDir",
      outDir,
      "--formats",
      opts.formats.join(","),
    ];
    // Bun.spawn execs the argv directly — no shell is involved unless
    // `shell: true` is passed, so a strict argv array is the whole surface.
    const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "pipe" });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill();
    }, timeoutMs);
    try {
      const code = await proc.exited;
      clearTimeout(timer);
      if (timedOut) {
        throw new Error(`export timed out after ${timeoutMs}ms`);
      }
      const [stderr, stdout] = await Promise.all([
        new Response(proc.stderr).text(),
        new Response(proc.stdout).text(),
      ]);
      if (code !== 0) {
        throw new Error(`export failed (exit ${code}): ${stderr.trim() || stdout.trim()}`);
      }
    } finally {
      clearTimeout(timer);
    }
    const manifestRaw = await readFile(join(outDir, "manifest.json"), "utf-8");
    const manifest = JSON.parse(manifestRaw) as {
      artifacts: Array<{ format: ExportFormat; file: string; sizeBytes: number; sha256: string }>;
    };
    return {
      artifacts: manifest.artifacts.map((a) => ({
        format: a.format,
        fileName: a.file,
        sizeBytes: a.sizeBytes,
        sha256: a.sha256,
      })),
    };
  } finally {
    // The temp dir (input recipe + compiler working dir) always goes away.
    // When the caller passed outDir, the artifacts live outside it and survive.
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
