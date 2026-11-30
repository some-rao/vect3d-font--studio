# Vect3D Font Studio — Architecture & Phased Implementation Plan (corrected for this VM)

Date: 2026-11-25 (pre-work version, corrected same day). Subject: build **Vect3D Font Studio**, a browser-based 2.5D vector font creation studio.

Build driver: **opencode 1.19.6** (at `~/.opencode/bin/opencode`), model **`opencode/deepseek-v4.1-flash-free`** (DeepSeek v4.1 Flash, free daily quota, no sign-in required). Headless build command: `opencode run -m opencode/deepseek-v4.1-flash-free --auto --dir <project> "<prompt>"`.

---

## SYSTEM CORRECTIONS — verified on this VM 2026-11-25 (these override §0 / §7 where they conflict)

- **Bun 1.4.4 is already installed** at `/opt/hatch-image/bin/bun`. Do NOT run the Bun install script from §7 step 1. If `bun` is ever missing (VM replaced), reinstall from the official Bun install page (bun.sh).
- **Project root is `~/workspace/vect3d-font-studio`** (NOT `~/vect3d-font-studio`).
- **The scaffold command in §7 step 2 does not exist.** There is no `bun create monorepo --template=bun:workspaces`. Scaffold manually: `mkdir` the layout, root `package.json` with `"workspaces": ["apps/*", "packages/*"]`, then `bun install`. (Bun workspaces are just a `package.json` field.)
- **Python 3.12.3 is present.** System pip is blocked (PEP 668, externally-managed environment) — create a project venv (`python3 -m venv .venv`) and install with `.venv/bin/pip install fonttools pytest`.
- **opencode free models confirmed:** `opencode models` lists `opencode/deepseek-v4.1-flash-free` plus other free models (beam, big-pickle, glm-5.3-flash, etc.). No API key, no sign-in.
- **VM limits:** 1.5 shared CPUs, 6 GB RAM. Playwright browser downloads are heavy — defer to Phase 3 and verify then.
- No Rust toolchain in this VM (not needed for this project).
- Work phase by phase. Run each phase's verification gate before moving on. Stop and report if a gate fails — do not silently skip a failing gate.
- Bun 1.4.4 defaults to isolated installs (each workspace has its own node_modules; root only symlinks its own deps). Cross-package imports resolve via workspace:* symlinks. Also: `bun test` exits 1 when zero test files exist, so Phase 0 ships one smoke test per package instead of 0 tests; `audit:random` excludes node_modules (vendored .d.ts files mention Math.random in comments).
- opentype.js 2.0.0 ships no TypeScript declarations — a minimal local `declare module "opentype.js"` lives in geometry-engine/src/opentype.d.ts and is duplicated in apps/web/src/opentype.d.ts (each package typechecks in its own program; triple-slash references are lint-forbidden). bezier-js 6.1.4 also ships no types — @types/bezier-js@4.1.3 (geometry-engine devDep) covers the API used. fontTools installed by pip is now 4.69.1 (plan pinned 4.68.0; requirements.txt still pins 4.68.0 for Phase 4).
- **Phase 3 built 2026-11-26 (Studio UI, gate green except Playwright — see below).** Deviations from the plan: (1) **Playwright browsers cannot be downloaded on this VM** — the CDN download times out through the egress proxy (`Failed to download Chrome for Testing 159.0.8154.6 (playwright chromium v1255), caused by Error: Download failure, code=1`, after a ~5 min TLS timeout). The smoke spec + config are written (`apps/web/e2e/smoke.spec.ts`, `apps/web/playwright.config.ts`) but cannot run here; run them on a machine with direct internet. The Phase 3 gate therefore rests on Vitest store tests + typecheck + lint + build + `audit:random`. (2) The e2e spec lives in `apps/web/e2e/`, NOT `apps/web/tests/e2e/` — `bun test` picks up any `*.spec.ts` under `tests/` and chokes on Playwright's `test()` ("Playwright Test did not expect test() to be called here"). For the same reason the web test script is `bun test src && vitest run` (bun test scoped to `src/` so the Vitest store tests in `tests/` run only under Vitest, not twice). (3) There is no `bunx` binary on this image — use `./node_modules/.bin/<bin>` or `bun x`. (4) The Studio's derived data (propagated cells, outlines) is computed in the Studio page with `useMemo`, not stored — the store holds only inputs. (5) `GridBuilderCanvas` paints by toggling lattice cells and stores the full edited cell set as a per-glyph override (`propagate ⊕ overrides`, §4.3). (6) `renderGlyph2D` was extracted from GeometryLab into `studio/canvas/render2D.ts` so the Studio hero and the lab pages share one renderer; GeometryLab was refactored onto it.
- **Phase 4 built 2026-11-26 (Export Pipeline, all green).** Deviations from the plan: (1) `PaintFormat.PaintSolid` is **2** in fontTools' otTables (1 is PaintColrLayers) — use the enum, never the bare int. (2) FontBuilder stamps real head timestamps at construction (`timestampNow()`); they are fixed to 2026-01-01 Mac-epoch (3850070400) — setting 0 triggers a "very low timestamp" warning/rewrite on every open. (3) Winding normalization is the compiler's job: the TS rect fixtures give holes the same winding as outers, which would fill the hole under the glyf nonzero rule — compile.py classifies contours by containment depth and forces outer clockwise / hole counter-clockwise; PNG holes are cut by drawing hole contours in transparent after the dark fill. (4) `runExport` gained an optional `outDir`: without it artifacts live in the UUID temp dir and are deleted with it (metadata-only return); the CLI passes its `--outDir` through so files survive — same result as "copy artifacts", one less copy. (5) Bun 1.4.4's `SpawnOptions` has no `shell` property — `Bun.spawn` never uses a shell by default, so the §6.8 "shell: false" requirement is satisfied by the default. (6) requirements.txt: fonttools pin bumped 4.68.0 → 4.69.1 (the verified installed version); pytest 9.2.0, brotli 1.2.1, pillow 13.0.0 pinned. (7) `exports/` added to .gitignore (generated output).
- **Phase 5 built 2026-11-27 (API + Persistence, all green).** Deviations from the plan: (1) Bun auto-serves a file's default export when it looks like a server (an object with `fetch`) — a Hono app qualifies, so `export default app` plus the `import.meta.main` Bun.serve block double-binds the port (EADDRINUSE) under `bun run`, and the process can survive on the auto-served instance, masking the failure; fix is a named export (`export const app`, no default export) — index.test.ts updated to the named import. (2) Importing @vect3d/geometry-engine into apps/api pulls its source into the api's typecheck program, so opentype.d.ts is duplicated into apps/api/src/ (same per-program reason as grid-font-engine and web). (3) apps/api/src/lib is 4 levels below the project root, not 3 — COMPILE_PY/PROJECT_ROOT in lib/compile.ts use "../../../..". (4) Artifact download needs two routes (top-level + png/ subdir) because Hono params match single segments; both delegate to one serveArtifact helper with a resolve+prefix traversal guard. (5) Export POST is synchronous — it awaits the compile and returns the finished job (succeeded/failed); no background worker in Phase 5. Jobs left "running" by a killed server are marked failed on next openDb. (6) PATCH uses a separate all-optional schema without defaults (the create schema's defaults would re-apply on missing keys). (7) Zod installed is v4 (4.6.7); validation errors read from `error.issues`. (8) The API compile helper must NOT share the web export-runner's `vect3d-export-` temp-dir prefix — the web cleanup test snapshots that prefix, and parallel package test runs made the API's in-flight temp dir fail it; the API uses `vect3d-api-export-` instead.
- **Phase 6 built 2026-11-27 (Hardening + Perf, all green).** Measured perf on this VM (1.5 shared CPUs — timings noisy, budgets carry ~2x headroom over the worst observed, not the mean): propagate+cellsToPath 36 glyphs res 20 mean ~390ms / max ~740ms (budget 1500ms), res 32 mean ~750ms / max ~840ms (budget 2000ms); per-glyph cellsToPath+buildGlyph3D worst 0.5ms — the plan's §6.1 50ms budget is kept as-is (100x headroom); 300-dot grid = 3600 walls exactly (12/dot, monotonic 1200→2400→3600, budget ≤ 3600); full export compile pass ~500–630ms (budget 5s, ~8x, to absorb cold Python startup); peak RSS ~80MB (budget < 1 GB — the plan's 8 GB is the target machine's RAM; this VM has 6 GB). Design: `apps/web/src/studio/workers/computeGrid.ts` is pure/DOM-free (propagate + overrides + cellsToPath) and unit-tested (4 bun tests); `gridWorker.ts` is a thin Vite worker wrapper; `useGridComputation` debounces 200ms, uses the worker when constructible, falls back to the main thread (node/vitest, Worker failure), ignores stale results by requestId, and computes the first paint synchronously so the Studio never mounts empty (worker takes over for later updates); the Studio shows a subtle "computing…" indicator. GridLab keeps its main-thread useMemo (lab page, no change). `scripts/perf-grid.ts` + root `perf:grid` runs 7 checks and exits non-zero on any budget failure; a bun perf test (`packages/grid-font-engine/src/perf.test.ts`) asserts the same budgets with ~3x margins for shared-CPU flakiness (export pass is script-only). `test:all` is now `typecheck && lint && test && audit:random && perf:grid` (fail-fast); CI runs `test:all` + pytest (setup-python 3.12, venv, valid YAML — PyYAML was needed to validate; it is NOT a project dependency). Deviations: (1) bare workspace specifiers (`@vect3d/...`) do NOT resolve from `scripts/` under Bun 1.4.4 isolated installs — perf-grid.ts imports the engines via relative paths; (2) PyYAML had to be pip-installed into the venv just to validate the CI file.
- **Phase 7 built 2026-11-30 (E2E + Launch, all green — including E2E).** The Phase 3 block is GONE: the Playwright browser download succeeded on this VM (chromium headless shell 159.0.8154.6, ~3.5 min download) and the full suite runs here — 7/7 in ~17–21 s. Specs: `apps/web/e2e/smoke.spec.ts` (5 tests: Studio default tab, alphabet click-to-select, DNA slider driving a worker recompute, Export panel formats, GridLab/GeometryLab tabs) and `apps/web/e2e/snapshots.spec.ts` (2 named snapshots: hero specimen + alphabet grid; linux baselines in `apps/web/e2e/snapshots.spec.ts-snapshots/`, generated 2026-11-30 and visually verified — hero shows the 2.5D extruded A, alphabet shows all 36 glyphs with A selected). First-run snapshot behavior: a missing snapshot fails once while Playwright writes it; the next run compares. Selector notes: the Studio has three canvases (hero 520, grid-builder 480, alphabet 480) — width alone cannot tell the two 480px canvases apart, so the specs use `canvas[width="480"]` + `.nth(1)` for the alphabet; the slider test moves Resolution 20→32 (the most expensive recompute) and waits explicitly for the "computing…" indicator to appear and clear, no fixed sleeps. Config: `workers: 1`, `fullyParallel: false`, `expect.timeout` 10 s, webServer `bun run dev` on 5173 (unchanged). Web tsconfig `include` gained `"e2e"` so the specs typecheck; root + web `e2e` scripts added (`bun run e2e`). CI gained a `playwright` job (install deps, `./node_modules/.bin/playwright install --with-deps chromium` from apps/web, `bun run e2e`); YAML validated with PyYAML. README rewritten for the finished project; CHANGELOG.md created. Fix found: a comment containing the literal string "Math.random" fails `audit:random` (the grep matches comments too — known since Phase 2) — reworded in snapshots.spec.ts. **No git repo:** the project directory is not a git repository (`git remote -v` fails), so CI cannot run until it is initialized and pushed — NOT done here, by design.

---

## 0. Preferences Review — Fit, and Improvements

Your proposed stack was validated against the current 2026 state of the ecosystem (via web search):

| Choice | Status | Verdict |
|---|---|---|
| React 19 + Vite + TS + Tailwind v4 + Shadcn/UI | React 19.3.1 is latest (Oct 2026); Tailwind v4.3.5 active | ✅ **Keep.** Use v4 CSS-first config: `@import "tailwindcss";` |
| Zustand | Fine (small, minimal API) | ✅ **Keep.** Later phase can add fine-grained subscriptions if renderer reactivity becomes a bottleneck. |
| `opentype.js` (2.0.0, Aug 2026) | Actively maintained | ✅ **Keep.** |
| `bezier-js` 6.1.4 | Maintained; maintainers ask for funding | ✅ **Keep** (watch for nags). |
| `clipper2-ts` v2.0.1-19 (Nov 2026) | Actively maintained, actively fixing bugs | ✅ **Keep.** |
| Python + `fontTools` 4.68.0 (Oct 2026); supports `SVG` table + `colorLib` COLRv1 | Requires Python ≥ 3.11 — we have 3.12.3 | ✅ **Keep.** |
| Bun workspaces | Bun 1.4.4 already installed in this environment | ✅ **Keep.** No install needed. |

**Improvements to the spec itself** (fit your vision better):

1. **Hybrid mode is worth 1 extra schema field.** Nothing forbids `mode: "hybrid"` = upload + grid later. Proposed scope: implement `grid` + `upload` strictly; hybrid is a noted stretch.
2. **Test runner split** — engines must be `bun test`-runnable (pure TS, zero DOM). For React components + E2E visual checks: Vitest + Playwright. Python: `pytest`.
3. **Determinism hook already in spec** — enforced via a repo-wide `bun run audit:random` grep in Phase 6.
4. **Verification gates** — defined per phase below.

---

## 1. Monorepo Layout (Exact)

```
vect3d-font-studio/
├── apps/
│   ├── web/                        # Vite + React 19 + TS + Tailwind v4 + Shadcn/UI + Zustand
│   │   ├── src/
│   │   │   ├── studio/
│   │   │   │   ├── canvas/         # 2D canvas renderer (render2D, materials.ts, lights.ts)
│   │   │   │   ├── controls/       # LeftControlPanel, GridBuilderCanvas, HeroSpecimen, AlphabetGrid
│   │   │   │   ├── store/          # useStudioStore (Zustand)
│   │   │   │   ├── gridEditor/     # interactive paint canvas (DotGrid, SquareGrid, TriangleGrid)
│   │   │   │   └── export/         # ExportPanel, export-runner.ts (Bun.spawn wrapper)
│   │   │   ├── api/                # handwritten fetch clients (Hono + Drizzle)
│   │   │   └── pages/              # Studio.tsx (assembles panels)
│   │   ├── tests/                  # Vitest (components, store, export-runner)
│   │   └── playwright.config.ts    # E2E smoke + screenshot snapshots
│   └── api/                        # Bun + Hono + bun:sqlite + Drizzle
│       ├── src/routes/             # projects.ts, exports.ts, uploads.ts
│       └── src/db/                 # drizzle schema.ts, migrate.ts
├── packages/
│   ├── shared/                     # TYPES ONLY, imported by web, engines, api
│   │   └── src/types/
│   │       ├── font.ts             # FontRecipe, ExportJob, ExportFormat, Glyph3D
│   │       ├── grid.ts             # GridStyleDNA, GridCell, GridTopology, MergeMode
│   │       ├── glyph.ts            # GlyphPath (canonical 1000 UPEM AST), GlyphSubPath
│   │       └── skeleton.ts         # CanonicalSkeleton, SkeletonPart (parametric format)
│   ├── geometry-engine/            # PURE TS, zero DOM, bun test + Web Worker safe
│   │   └── src/
│   │       ├── normalize.ts        # normalizeTo1000, flattenCurve (deterministic), scaleAndCenter
│   │       ├── extrude.ts          # walls, bevels, perspective taper, inward/outward offsets
│   │       ├── normals.ts          # per-wall light-relative normals (azimuth + elevation)
│   │       ├── merge.ts            # unionPaths, intersect, flatten (wraps clipper2-ts)
│   │       ├── upload.ts           # parseUploadedFont (magic bytes, ≤5MB, opentype.js → GlyphPath)
│   │       └── materials.ts        # 5 preset shaders: chrome, liquidMetal, glassPuff, celShaded, halftonePop
│   └── grid-font-engine/           # PURE TS, zero DOM
│       └── src/
│           ├── grids.ts            # makeDotGrid, makeSquareGrid, makeTriangleGrid
│           ├── cells.ts            # stamp/merge cells → discrete & boolean modes, snap tolerance
│           ├── dna.ts              # extractDNA(seeds) → GridStyleDNA (deterministic, seeded RNG)
│           ├── propagate.ts        # propagate(dna) → Record<glyph, GridCell[]>
│           ├── skeletons.ts        # CanonicalSkeletons for A–Z + 0–9 (parametric, deterministic)
│           ├── rng.ts              # mulberry32(hash) — zero Math.random
│           └── cellsToPath.ts      # cells + DNA → GlyphPath (the shared 1000 UPEM pipeline)
├── workers/
│   └── font-compiler/
│       ├── compile.py              # Python CLI: --input recipe.json --outDir UUID --formats ...
│       └── tests/                  # pytest
├── tests/                          # E2E smoke + visual snapshot tests (Playwright)
├── scripts/                        # seed-font.py, export-recipe.json, dev helpers
└── docs/
    └── ARCHITECTURE.md, README.md
```

**Package boundaries (enforced by imports):**
- `shared` ← imported by everyone. Contains **no runtime code**.
- `geometry-engine` imports `shared`, `bezier-js`, `clipper2-ts`, `opentype.js`. **Imports no DOM.**
- `grid-font-engine` imports `shared` only (can run in a Web Worker).
- `api` imports `shared` (mirror with Drizzle schema) and spawns `workers/font-compiler/compile.py` via `Bun.spawn`.
- `apps/web` imports `shared` + both engines.

---

## 2. Shared TypeScript Schemas (`packages/shared/src/types/`)

### 2.1 `grid.ts` — Grid DNA & cells

```ts
export type GridTopology = "dot" | "square" | "triangle";
export type MergeMode = "discrete" | "boolean";

export interface GridStyleDNA {
  topology: GridTopology;
  resolution: number;          // cells/axis (square, triangle); dots-per-em (dot)
  cellGap: number;             // spacing in grid units
  cornerRadius: number;        // 0..1 fraction of cell width; 0 = square
  mergeMode: MergeMode;
  stemThickness: number;       // vertical stroke width, cells (from H seed)
  crossbarHeight: number;      // H crossbar thickness, cells (from H seed)
  outerBevel: number;          // outer-corner bevel, cells (from O seed)
  diagonalSteps: number;       // diagonal primitive step size, cells
  seeds: string[];             // seed glyph names used, e.g. ["H","O"]
}

export interface GridCell { x: number; y: number; active: boolean; }
```

### 2.2 `glyph.ts` — Canonical `GlyphPath` AST (the **only** glyph format; both modes normalize to it)

```ts
export interface GlyphPath {
  glyph: string;
  upem: 1000;
  /** Outline contours in y-up, baseline = 0, x in [0,1000] */
  subPaths: GlyphSubPath[];
}
export interface GlyphSubPath { commands: GlyphPathCommand[] }

export type GlyphPathCommand =
  | { type: "M"; x: number; y: number }
  | { type: "L"; x: number; y: number }
  | { type: "C"; c1x: number; c1y: number; c2x: number; c2y: number; x: number; y: number }
  | { type: "Q"; cx: number; cy: number; x: number; y: number }
  | { type: "Z" };
```

### 2.3 `font.ts` — `FontRecipe` + 2.5D view + materials + export

```ts
export interface FontRecipe {
  id: string;
  name: string;
  mode: "grid" | "upload";                    // stretch: add "hybrid" later
  gridStyle: GridStyleDNA | null;             // grid mode only
  glyphs: Record<string, GlyphPath>;          // normalized A–Z + 0–9 (+ uploaded glyphs in upload mode)
  glyphOverrides: Record<string, GridCell[]>; // grid mode: manual overrides per glyph
  two5D: {
    extrusion: number;        // wall depth (UPEM)
    bevelDepth: number;       // inward bevel amount
    perspectiveTaper: number; // 0..1: top-face width shrink per depth step
  };
  lighting: { azimuthDeg: number; elevationDeg: number };
  materials: { preset: MaterialPresetId; params: MaterialParams };
  exportFormats: ExportFormat[];
  createdAt: number; updatedAt: number;
}

export type ExportFormat = "ot-svg-otf" | "colrv1-ttf" | "colrv1-woff2" | "svg-sprites" | "png-sprites";
export type ExportJobStatus = "queued" | "running" | "succeeded" | "failed";
export interface ExportJob {
  id: string; recipeId: string; formats: ExportFormat[]; status: ExportJobStatus;
  artifacts?: Array<{ format: ExportFormat; url: string; sizeBytes?: number }>;
  error?: string;
}
```

### 2.4 `skeleton.ts` — Canonical skeleton format (parametric parts)

```ts
export type SkeletonPart =
  | { type: "stem";     x: number; y: number; w: number; h: number }           // rectangle
  | { type: "oval";     cx: number; cy: number; rx: number; ry: number }      // capsule/ellipse
  | { type: "crossbar"; x: number; y: number; w: number; h: number }          // H crossbar
  | { type: "arch";     cx: number; cy: number; r: number; w: number }       // bowl arc
  | { type: "hole";     cx: number; cy: number; rx: number; ry: number };    // inner hole
export interface CanonicalSkeleton { glyph: string; parts: SkeletonPart[] }
```

`packages/grid-font-engine/src/skeletons.ts` exports `CANONICAL_SKELETONS: CanonicalSkeleton[]` for `A–Z` and `0–9` — hand-authored parametric, deterministic (see §4).

### 2.5 `Glyph3D` — 2.5D view (walls + normals) for the 2D canvas renderer

```ts
export interface GlyphWall { poly: number[][]; }                 // wall polygon in 1000 box
export interface Glyph3D {
  glyph: string;
  outline: GlyphPath;
  walls: GlyphWall[];
  normals: Array<{ x: number; y: number }>;                      // per wall poly vertex
  lights: { azimuthDeg: number; elevationDeg: number };
}
```

---

## 3. Grid Builder Fundamentals (`packages/grid-font-engine`)

- `grids.ts`:
  - `makeSquareGrid(resolution)`: cells at integer lattice, stamps of size `1×1` minus `cellGap`.
  - `makeDotGrid(resolution, gap)`: disks of radius `0.5 × resolution` at lattice points; resolution = dots/em.
  - `makeTriangleGrid(resolution)`: equilateral triangles, pointy-top; adjacency via `neighborsTri(x, y)` (6 neighbors, alternating).
- `cells.ts`:
  - `stampDiscrete(cells, dna)` → `GridCell[]` (merge mode = identity, islands allowed).
  - `mergeBoolean(cells, dna)` → `GridCell[]`: stamps rasterized to polygons via `cellsToPolys(cells)` (bounding boxes), then `union(polys, FillRule.NonZero)`; snap tolerance 5 UPEM when converting circles→squares.
  - `cellsToOutline(cells, dna): GlyphPath` — stamp polygons → `union` (boolean mode) → `extractPaths()` (polygonize islands; islands become subPaths) → `normalizeTo1000()` (geometry-engine).
  - Per-glyph cache (WeakMap) for perf (§6.1).

---

## 4. Style DNA Extraction + Propagation (the core algorithm)

### 4.1 `extractDNA(seeds: GlyphPath[]): GridStyleDNA` — from seed glyphs H + O (deterministic)

```
Input: seeds["H"], seeds["O"] (normalized GlyphPaths, 1000 box).

H → extraction:
  stems = two largest closed contours by area (the two vertical strokes)
  stemThickness = median(stem.bbox.width)              // vertical stroke width
  crossbar = contour with max bbox.height intersecting both stems
  crossbarHeight = crossbar.bbox.height
  cellGap = min over (stem edges) of horizontal gap between stem bounding boxes
  cornerRadius  = median(rounded cap radius)           // ≈ stemThickness/2 for rounded caps
  mergeMode = "boolean" if stems are connected, else "discrete"

O → extraction:
  outerRing = contour of O
  outerBevel = cellGap (outer-corner bevel); radius inferred as O.bbox/2

dna = {
  topology: "square" (default; "dot" or "triangle" selectable),
  resolution: stemsSpacing × 5,
  cellGap, cornerRadius, mergeMode,
  stemThickness, crossbarHeight, outerBevel,
  diagonalSteps: 0,                                   // improved in Phase 2 with extra seeds
  seeds: ["H", "O"]
}
```

All measurements derived from geometry (no Math.random).

### 4.2 `propagate(dna): Record<string, GridCell[]>` — seeds → A–Z + 0–9

```
rng = mulberry32(fnv1a("vect3d:" + fingerprint(dna)))      // seeded, deterministic
out = {}
for glyph of [...A-Z, ...0-9]:
  skeleton = CANONICAL_SKELETONS.find(g => g.glyph === glyph)   // exists for A–Z + 0–9
  cells = rasterizeSkeleton(skeleton, dna, rng)
      // per SkeletonPart: stamp discs (dot grid), squares (square), triangles (triangle)
      // with deterministic jitter(±1 cell) for visual interest, using rng
  out[glyph] = dna.mergeMode === "boolean" ? mergeBoolean(cells, dna) : cells
return out
```

### 4.3 Style-DNA update loop
- `cellsToOutline(propagate(dna), dna)` — every DNA change re-renders all generated glyphs.
- Manual overrides stored separately: `FontRecipe.glyphOverrides[glyph] = GridCell[]`.
- UI: `rerender(dna, overrides)` = `cellsToOutline(mergeBoolean(propagate(dna) ⊕ overrides))`.

### 4.4 Canonical skeleton format example (`skeletons.ts`)

```ts
{ glyph: "H", parts: [
  { type: "stem", x: 100, y: 0,   w: 8, h: 650 },   // x = px in 1000 box, 0 at left
  { type: "stem", x: 400, y: 0,   w: 8, h: 650 },
  { type: "crossbar", x: 90, y: 330, w: 220, h: 40 },
]}
```

Skeletons are data — easy to tune later; `A–Z + 0–9` = 36 glyphs authored.

---

## 5. Phases with Verification Gates

| Phase | Scope | Deliverables | Gate |
|---|---|---|---|
| **0 — Foundation** | Repo skeleton, toolchain | Monorepo, shared types, eslint/prettier, CI, install docs | `bun install` + `bun run typecheck` + `bun test` (pass, 0 tests) + `bun run lint` |
| **1 — Geometry Engine** | `packages/geometry-engine` | `normalizeTo1000`, `extrudeWalls` (splits curves at silhouette tangents), bevel/puff offsets, inward/outward offsets, `normals`, `upload.ts` (opentype.js + magic bytes + 5MB), `materials.ts` (5 presets) | `bun test` — N unit tests (bounds → 1000, holes preserved, normals outward, upload round-trip, deterministic) |
| **2 — Grid Font Engine** | `packages/grid-font-engine` | `grids.ts`, `cells.ts` (discrete/boolean, snap 5), `cellsToPath`, `dna.ts`, `propagate.ts`, `skeletons.ts` (36), `rng.ts` | `bun test` — DNA extraction tolerances, propagation returns 36 glyphs (A–Z, 0–9) each a valid GlyphPath, overrides apply, determinism: `propagate(dna) === propagate(dna)` deep-equal |
| **3 — Studio UI (2D canvas)** | `apps/web` + engines | Canvas renderer, Zustand store, Left panel (Mode switcher, grid controls, 2.5D sliders, presets, Light Orb, Extrusion Joystick), Center (grid paint canvas + hero specimen), AlphabetGrid, GridBuilder canvas | Vitest store tests (determinism, no Math.random); Playwright smoke test renders blank canvas + specimen PNGs |
| **4 — Export Pipeline** | `workers/font-compiler` + web `export-runner.ts` | `compile.py` (OT-SVG `.otf`, COLRv1 `.ttf`, `.woff2`, deterministic), `export-runner.ts` (Bun.spawn argv safety, UUID temp dirs, cleanup) | `pytest` (fixture OTF → contains SVG + COLRv1 + deterministic bytes) + `bun test` (spawn runner, cleanup, error path) |
| **5 — API + Persistence** | `apps/api` | Hono routes (projects CRUD, exports, uploads), Drizzle schema (mirrors shared types), sqlite | `bun test` (route handlers with in-memory DB, upload validation tests) |
| **6 — Hardening + Perf** | Repo-wide | `grep -rn Math.random` audit, lazy/Worker offload of A–Z recalc (debounced), perf tests (multi-island extrusion budget), 8GB memory smoke test | `bun run audit:random` passes; `bun run perf:grid` within budget; CI runs full `bun run test:all` |
| **7 — E2E + Launch** | `tests/`, `docs/` | Playwright E2E (grid paint → export → download asserts), visual snapshots, README, install docs, CHANGELOG | `bun run test:all` green; README quickstart reproducible |

---

## 6. Trickiest Edge Cases — Solutions + Unit Tests

### 6.1 Multi-island dot-grid extrusion performance
- **Solution:** union first (`unionPolys`), then extrude each island. Cache walls per `(glyph, dnaFingerprint)` via WeakMap.
- **Perf budget:** ≤ 4,000 cells/em → assert render time of `cellsToPath + extrudeWalls` < 50ms (logged). Unit test: 300-dot grid → walls ≤ 300 × wallsPerIsland, monotonic in count.

### 6.2 Triangle-grid neighbor winding
- Triangles alternate pointy-top/bottom; polygons always CCW; `union` with `FillRule.NonZero` tolerates it.
- **Test:** `makeTriangleGrid(4)` → neighbor graph symmetric, `area > 0` for all cells, `union` of neighbors → area close to sum.

### 6.3 Self-intersecting offsets
- Offsets use `inflatePaths(paths, offset, JoinType.Round)` then `intersect(result, original)` to preserve counters (holes stay holes).
- **Tests:** letter "B" from a grid → `extrudeWalls` preserves inner hole count; offset(outline) ∩ outline area > 0 (no NaNs); deterministic.

### 6.4 SVG↔OpenType coordinate flipping
- Convention: `GlyphPath` y-up, baseline = 0, box = [0,1000].
- `toSvgPath(ast)` → `y_svg = 1000 - y`. **Round-trip test:** `fromSvgPath(toSvgPath(ast)) ≡ ast`.

### 6.5 Determinism (spec: "zero Math.random()")
- `rng.ts`: `mulberry32(fnv1a(string))` — seeded; grep audit in Phase 6.
- **Tests:** `propagate(dna)` twice → deep-equal; materials `paint(walls, params)` twice → equal.

### 6.6 Merge tolerance (discrete vs boolean)
- Snap tolerance `SNAP_TOL = 5` UPEM (≈ half a grid unit). Dots 4 apart merge; 6 apart don't.
- **Test:** two dot cells 4 units apart → 1 island; 7 units apart → 2 islands.

### 6.7 Deterministic upload normalization
- `parseUploadedFont`: magic-byte check (`0x00010000` / `OTTO` / `ttcf`), size ≤ 5MB (reject with error path).
- **Tests:** valid TTF fixture → `GlyphPath` bounds = [0,1000], hole of "o" preserved; invalid magic → throws; >5MB → throws.

### 6.8 `Bun.spawn` security
- Strict argv arrays (`Bun.spawn(["python3", path, ...])`), `shell: false`, UUID-named temp dir (`crypto.randomUUID()`), `try/finally` guaranteed cleanup, timeout on the compiler step.

---

## 7. Getting Started (corrected)

```bash
# 1. Toolchain — Bun 1.4.4 and Python 3.12.3 already present on this VM. Skip installs.
bun --version && python3 --version

# 2. Scaffold the monorepo (MANUAL — no bun:workspaces template exists)
mkdir -p ~/workspace/vect3d-font-studio
cd ~/workspace/vect3d-font-studio
# root package.json with "workspaces": ["apps/*", "packages/*"], then create apps/ + packages/ layout from §1

# 3. Phase 0 gates
bun install && bun run typecheck && bun test && bun run lint

# 4. Work phase-by-phase using the gates in §5
```

---

## 8. Summary of Improvements Over the Original Spec

1. **Test infrastructure:** Vitest + Playwright for web (React standard), `bun test` for pure engines (zero DOM by design), pytest for Python — replacing ad-hoc tests.
2. **`Glyph3D` type** (walls + normals): clean contract separating the 2.5D math (geometry-engine) from the AST (shared).
3. **Split engines by purity:** `geometry-engine` (2.5D math) vs `grid-font-engine` (grids, style DNA, propagation) — both pure, Worker-safe.
4. **"Style DNA update" loop as a first-class concept:** re-render generated glyphs on DNA change; overrides kept separately.
5. **Perf + security guardrails built in from Phase 1:** WeakMap caches, seeded RNG, spawn safety, perf tests.
