import { access, constants, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ExportFormat, FontRecipe } from "@vect3d/shared";

export interface CompileArtifact {
  format: ExportFormat;
  file: string;
  sizeBytes: number;
  sha256: string;
}

const COMPILE_PY = resolve(import.meta.dir, "../../../../workers/font-compiler/compile.py");
const PROJECT_ROOT = resolve(import.meta.dir, "../../../..");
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
 * Run the font compiler (workers/font-compiler/compile.py) as a subprocess,
 * writing artifacts into a persistent outDir the caller owns.
 *
 * Security (PLAN.md §6.8): strict argv array, no shell (Bun.spawn execs
 * directly by default), UUID temp dir under os.tmpdir() for the input recipe,
 * timeout that kills the process, try/finally cleanup of the temp dir.
 */
export async function runCompile(opts: {
  recipe: FontRecipe;
  formats: ExportFormat[];
  outDir: string;
  python?: string;
  timeoutMs?: number;
}): Promise<CompileArtifact[]> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const python = await resolvePython(opts.python);
  const tmpDir = join(tmpdir(), `vect3d-api-export-${crypto.randomUUID()}`);
  await mkdir(tmpDir, { recursive: true });
  try {
    const inputPath = join(tmpDir, "recipe.json");
    await writeFile(inputPath, JSON.stringify(opts.recipe), "utf-8");
    await mkdir(opts.outDir, { recursive: true });
    const argv = [
      python,
      COMPILE_PY,
      "--input",
      inputPath,
      "--outDir",
      opts.outDir,
      "--formats",
      opts.formats.join(","),
    ];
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
    const manifestRaw = await readFile(join(opts.outDir, "manifest.json"), "utf-8");
    const manifest = JSON.parse(manifestRaw) as { artifacts: CompileArtifact[] };
    return manifest.artifacts;
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
