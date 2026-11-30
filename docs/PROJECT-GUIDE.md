# Vect3D Font Studio — Project Guide

> **Last verified:** 2026-11-30 on Windows 11, Bun 1.4.3, Node 22.18.0,
> Python 3.12.4, fontTools 4.69.1. Re-run the commands in
> [Verification](#15-verification-and-operations) before trusting the numbers.
>
> **Visual map:** [`project-map.html`](project-map.html) · **Short architecture:**
> [`ARCHITECTURE.md`](ARCHITECTURE.md) · **Key decision:**
> [`adr/0001-pure-engines-and-subprocess-compiler.md`](adr/0001-pure-engines-and-subprocess-compiler.md)
> · **Original spec:** [`../PLAN.md`](../PLAN.md) · **History:** [`../CHANGELOG.md`](../CHANGELOG.md)

This guide is the working mental model of the repository: what each piece does,
how data moves, what is guaranteed, what is currently weak, and where to start.
It follows the system-design frame — requirements → components → data flow →
trade-offs → risks — and links every claim to source.

---

## 1. What this project is

Vect3D Font Studio is a **browser-based 2.5D vector font studio**. A designer can:

1. generate a font from a **grid** (dot / square / triangle), or **upload** an
   existing TTF/OTF;
2. extract a **style DNA** from two seed glyphs (`H` + `O`) and propagate it to
   all 36 glyphs (A–Z + 0–9);
3. paint per-glyph overrides on a lattice;
4. preview the selected glyph with **2.5D extrusion, bevel, taper, light and
   material presets** on a 2D canvas;
5. export real font artifacts — **OT-SVG `.otf`**, **COLRv1 `.ttf` / `.woff2`**,
   SVG sprites and PNG sprites;
6. save projects to a local Bun/Hono API backed by SQLite.

“2.5D” is deliberate: there is no WebGL scene. The geometry engine builds
extruded wall polygons and per-wall normals, and the renderer shades them with
Canvas 2D. That keeps the renderer small, deterministic and testable.

### Current maturity

| Area | State |
| --- | --- |
| Grid font generation | Working, 36 glyphs, deterministic |
| Upload path | Working (TTF/OTF, 5 MB, magic bytes) |
| 2.5D preview | Working (walls, bevel, taper, 5 materials) |
| Export compiler | Working (5 formats, byte-deterministic) |
| API + persistence | Working (projects/exports/uploads), synchronous export |
| Off-main-thread recompute | Working (200 ms debounce + Web Worker + fallback) |
| Tests | 153 passing (141 TypeScript, 12 Python) |
| E2E | 7 Playwright tests exist; not re-run in this pass |
| UI ↔ API integration | Partial: save works, server export/load-projects not wired |

---

## 2. System context

```mermaid
flowchart LR
  D[Designer] -->|paint, sliders, select| W

  subgraph Browser["Browser — apps/web"]
    W[Studio UI<br/>React 19 + Zustand]
    K[Web Worker<br/>computeGrid]
    C[Canvas 2D<br/>walls + top face]
    W <-->|DNA + overrides / cells + outlines| K
    W --> C
  end

  W -->|JSON projects, uploads, exports| A[API<br/>Bun + Hono :3001]
  A -->|Drizzle| DB[(SQLite<br/>bun:sqlite)]
  A -->|Bun.spawn argv, 30 s timeout| P[Python compiler<br/>fontTools + Pillow]
  P -->|fonts, sprites, manifest| F[(Artifact directory)]
  A -->|Bun.file| W
  P -.->|optional CLI path| F
```

**Trust boundaries.** The API is a local development service: no auth, CORS is
fixed to `http://localhost:5173`, and the database is a file under
`apps/api/data/` (gitignored). Do not expose it to the internet without adding
authentication, request limits and per-user storage.

---

## 3. Requirements and constraints

### Functional requirements

- Build a complete A–Z + 0–9 font from a small style description.
- Keep manual edits per glyph without losing the generated style.
- Preview lighting/extrusion/material without exporting.
- Emit real fonts usable by browsers and design tools.
- Persist and re-export projects.

### Non-functional requirements

- **Determinism:** the same recipe must produce the same cells, outlines and
  bytes. No `Math.random` anywhere (`bun run audit:random`).
- **Responsiveness:** a full-alphabet recompute costs hundreds of milliseconds;
  it must not block slider dragging (debounce + worker).
- **Purity:** engines must run in a Web Worker, Node/Bun tests and the browser
  without DOM access.
- **Safety:** the compiler is a subprocess, so argv must be strict, the shell
  unused, temp dirs cleaned, and execution time bounded.
- **Portability:** Linux is the CI target; Windows is a first-class dev target
  after the 2026-11-30 portability fixes.

### Constraints

- Bun workspaces; React 19 + Vite + Tailwind v4; Zustand.
- TypeScript engines + a Python font compiler (fontTools is far more mature
  than JS font writers for COLRv1/SVG/woff2).
- Single local SQLite database; no background job service.
- The reference VM is small (1.5 shared CPUs, 6 GB RAM); budgets include
  headroom for noisy timings.

---

## 4. Repository map

| Path | Runtime | Responsibility |
| --- | --- | --- |
| `apps/web` | Browser | Vite + React 19 Studio, Zustand store, canvas renderer, worker, export panel |
| `apps/api` | Bun | Hono routes, Zod validation, Drizzle + `bun:sqlite`, compile helper |
| `packages/shared` | Types only | `GlyphPath`, `GridStyleDNA`, `FontRecipe`, `Glyph3D`, skeleton types |
| `packages/geometry-engine` | Pure TS | Normalize, extrude, normals, boolean merge, upload parsing, materials |
| `packages/grid-font-engine` | Pure TS | Grids, cells, DNA extraction, propagation, skeletons, seeded RNG, cells→path |
| `workers/font-compiler` | Python | `compile.py` + pytest; emits fonts/sprites/manifest |
| `scripts/export-font.ts` | Bun | End-to-end CLI export from the default DNA or a recipe |
| `scripts/perf-grid.ts` | Bun | Seven performance/memory budget checks |
| `apps/web/e2e` | Playwright | Smoke tests + two visual snapshots |

### Dependency graph

```mermaid
flowchart TD
  S[shared<br/>types only]
  G[geometry-engine<br/>bezier-js, clipper2-ts, opentype.js]
  F[grid-font-engine]
  W[web<br/>React, Zustand, Vite]
  A[api<br/>Hono, Drizzle, Zod]
  C[font-compiler<br/>Python]

  G --> S
  F --> S
  F --> G
  W --> S
  W --> G
  W --> F
  A --> S
  A --> G
  A -.->|spawn| C
```

**Important correction to older docs:** `grid-font-engine` depends on
`geometry-engine` (see `packages/grid-font-engine/package.json`), because
`cellsToPath.ts` uses `unionPolys`, `polysToGlyphPath` and `SNAP_TOL`.
`ARCHITECTURE.md` previously said “shared only”. The purity guarantee still
holds: both engines are DOM-free and worker-safe. Update any mental model that
treats the grid engine as standalone.

---

## 5. The data contracts

Everything enters and leaves through a small set of shared types
(`packages/shared/src/types/`).

### `GlyphPath` — the one glyph format

```ts
interface GlyphPath {
  glyph: string;
  upem: 1000;                 // always 1000
  subPaths: { commands: Command[] }[]; // y-up, baseline = 0, box [0,1000]
}
type Command =
  | { type: "M"; x: number; y: number }
  | { type: "L"; x: number; y: number }
  | { type: "C"; c1x: number; c1y: number; c2x: number; c2y: number; x: number; y: number }
  | { type: "Q"; cx: number; cy: number; x: number; y: number }
  | { type: "Z" };
```

Grid mode builds this from cells; upload mode parses it from a font. The 2.5D
view is always **derived**, never stored.

### `GridStyleDNA`

Controls topology (`dot` / `square` / `triangle`), resolution, cell gap, corner
radius, merge mode, stem thickness, crossbar height, outer bevel, diagonal
steps and the seed names. `DEFAULT_DNA` lives in
`apps/web/src/studio/store/useStudioStore.ts` (square, resolution 20, boolean
merge).

### `FontRecipe`

The persisted project: mode, DNA, glyphs, per-glyph overrides, 2.5D settings,
lighting, materials, formats and timestamps. The SQLite row mirrors it with JSON
columns.

### `Glyph3D`

`outline + walls + normals + lights`. Walls are quads `[a, b, bTop, aTop]`;
normals are one per wall vertex. This is the contract between pure geometry and
the canvas renderer.

---

## 6. Pipeline A — grid font generation (the core loop)

```mermaid
flowchart LR
  H[H + O seed<br/>GlyphPath] --> DNA[extractDNA<br/>stems, crossbar, gap, merge]
  DNA --> D[GridStyleDNA]
  D --> P[propagate<br/>seeded RNG per fingerprint]
  P --> C[36 cell sets<br/>A–Z + 0–9]
  O[manual overrides] --> M[applyOverrides<br/>override replaces glyph]
  C --> M
  M --> T[cellsToPath<br/>stamp → union → GlyphPath]
  T --> G[GlyphPath<br/>1000 UPEM, y-up]
  G --> X[buildGlyph3D<br/>walls + normals]
  X --> R[renderGlyph2D<br/>canvas]
```

### 6.1 `extractDNA(seeds)` — `packages/grid-font-engine/src/dna.ts`

- Finds the two stems of `H` either as tall/narrow contours or, for a
  single-contour real font outline, as paired vertical edges.
- Measures stem thickness (median), stem center distance, crossbar height,
  minimum gap, and decides `mergeMode` (`boolean` when the crossbar touches both
  stems).
- Derives `resolution = clamp(round(stemSpacing / stemThickness × 5), 8, 64)`.
- Uses `O` for the outer bevel/rounding signal and `hasRoundedCaps`.
- Throws if `H`/`O` are missing or have no outline. Pure geometry; no random.

### 6.2 `propagate(dna)` — `packages/grid-font-engine/src/propagate.ts`

- Seeds one RNG: `mulberry32(fnv1a("vect3d:" + dnaFingerprint(dna)))`.
- For each of the 36 hand-authored skeletons, rasterizes each part
  (`stem`, `crossbar`, `oval`, `arch`, `diagonal`) by testing lattice cell
  centers.
- Applies modest deterministic jitter: 20 % of cells, one axis, one step,
  accepted only if the destination touches a live cell and removing the source
  keeps its neighbors connected.
- Fills diagonal-only gaps (`enforce4Connectivity`) so the boolean union stays
  one outer contour plus holes.
- Removes cells inside `hole` parts.
- Applies `mergeBoolean` (union with snap) or `stampDiscrete` (identity).

The output is 36 `GridCell[]` arrays. A DNA change therefore changes every
generated glyph; manual edits must be stored separately.

### 6.3 `applyOverrides`

A painted override **replaces** the generated cells for that glyph
(`propagateWithOverrides`). It is not additive, so painting a glyph does not
accumulate on every DNA change.

### 6.4 `cellsToPath(glyph, cells, dna)` — `packages/grid-font-engine/src/cellsToPath.ts`

- Converts each cell to a stamp polygon for the topology
  (`grids.ts:cellPolygon`): square/rounded octagon, 12-gon dot, alternating
  triangle.
- **Boolean mode:** `unionPolys` first, then bridge any pair of islands closer
  than `SNAP_TOL = 5` UPEM with a 3-UPEM-wide bridge, then union again. This
  avoids the fragmenting that grow–union–shrink causes on ragged rings.
- **Discrete mode:** each stamp stays its own sub-path (islands allowed).
- Rounds coordinates and caches the result per cell-array object + DNA
  fingerprint (`WeakMap`).
- Deliberately does **not** call `normalizeTo1000`: cells already span the 1000
  box, and rescaling would stretch narrow glyphs such as `I`.

### 6.5 Why this is deterministic

`dnaFingerprint` fixes field order; the RNG is seeded; all geometry is computed
from numbers; `Math.random` is forbidden and audited. The same DNA produces
deep-equal cells and outlines across runs, machines and the worker/main-thread
split.

---

## 7. Pipeline B — upload mode

`packages/geometry-engine/src/upload.ts`:

1. Reject > 5 MB (`MAX_FONT_BYTES`).
2. Check magic bytes: `00 01 00 00` (TrueType), `OTTO` (CFF/OpenType), `ttcf`
   (collection).
3. Parse with `opentype.js`; map each present A–Z/0–9 character to a path.
4. Convert opentype commands → canonical `GlyphPath` via
   `fromOpenTypePath` → `normalizeTo1000` (y-flip, scale, translate, close).
5. Missing characters are skipped; zero results is an error in the UI.

The API route (`apps/api/src/routes/uploads.ts`) reuses the same parser after
checking the extension, size and magic bytes, then stores the parsed glyphs as
JSON.

---

## 8. Pipeline C — 2.5D rendering

`packages/geometry-engine`:

- `extrude.ts` flattens curves with **silhouette splits** (tangents parallel to
  the extrusion direction), optionally bevels via inward inflate, shrinks the
  top face toward each contour centroid by `taper`, and builds one quad per
  outline edge. Walls are cached per outline object + options.
- `normals.ts` computes outward normals from edge winding; the outer contour’s
  winding sets the rotation for every wall (holes wind opposite, so their normals
  point into the hole). Lighting is ambient 0.6 + diffuse; no NaN on degenerate
  normals.
- `materials.ts` is pure data: five presets (`chrome`, `liquidMetal`,
  `glassPuff`, `celShaded`, `halftonePop`) map light intensity to
  `{ base, edge, dotDensity, alpha }`. No Canvas objects cross the package
  boundary.

`apps/web/src/studio/canvas/render2D.ts` flips the 1000-box into screen space,
fills the walls, clips halftone dots, strokes edges and draws the top face.
`AlphabetGrid` and the grid builder use `drawGlyphOutline` with even-odd fill so
holes stay empty.

---

## 9. Pipeline D — export

There are two export paths today.

### 9.1 Client-side recipe + CLI (what the UI button does)

`ExportPanel` builds `recipe.json` from the current outlines and downloads it
(plus `sprite.svg` if selected). It shows the exact CLI command:

```bash
.venv/bin/python workers/font-compiler/compile.py \
  --input recipe.json --outDir exports/MyFont --formats ot-svg-otf,colrv1-ttf
```

or, from the repo root:

```bash
bun scripts/export-font.ts --outDir exports/MyFont
bun scripts/export-font.ts --outDir exports/MyFont --formats ot-svg-otf,colrv1-ttf
bun scripts/export-font.ts --recipe recipe.json --outDir exports/MyFont
```

### 9.2 API-side export (available, not wired to the UI)

```mermaid
sequenceDiagram
  participant U as Studio
  participant A as API
  participant D as SQLite
  participant R as runCompile
  participant P as compile.py
  participant F as Filesystem

  U->>A: POST /projects/:id/exports {formats}
  A->>D: insert export job (running)
  A->>R: recipe + formats + outDir
  R->>P: Bun.spawn(argv), 30 s timeout
  P->>F: .otf/.ttf/.woff2/svg/png + manifest.json
  P-->>R: exit 0 + manifest
  R-->>A: artifacts[]
  A->>D: update job (succeeded | failed)
  A-->>U: job JSON with artifacts
  U->>A: GET /exports/:id/artifacts/:file
  A->>F: Bun.file
  A-->>U: bytes with Content-Type
```

**Current gap:** `ExportPanel` only calls `createProject`; it never calls
`createExport`, and there is no project picker to reopen saved projects. The
API surface exists and is tested; the UI wiring is the next product step.

### 9.3 Compiler internals — `workers/font-compiler/compile.py`

- Validates the recipe strictly: name, single-character glyph keys, UPEM 1000,
  non-empty sub-paths that start with `M` and end with `Z`, finite numeric
  commands.
- Fixes contour winding by containment depth (outer clockwise, holes
  counter-clockwise) before the glyf nonzero fill rule.
- Builds a TTF-flavored font with `FontBuilder`, converts cubics to quadratics
  with `Cu2QuPen`, adds COLRv1 (`PaintSolid` via the enum, never the raw int) and
  CPAL; optionally adds the `SVG ` table.
- Sorts glyph order and manifest keys, fixes `head.created/modified` to
  2026-01-01 (Mac epoch `3850070400`), so recompiles are byte-identical.
- PNG sprites: 256×256, dark contours then holes drawn transparent.
- Writes `manifest.json` with format, relative file, size and SHA-256.

Artifacts are written to the caller’s `outDir`: `exports/<name>/` for the CLI,
`apps/api/data/exports/<jobId>/` for the API (both gitignored). On API failure
the job directory is removed; on server restart, jobs stuck in `running` are
marked `failed` when the DB opens.

---

## 10. API reference

Base URL: `http://localhost:3001`; CORS allows `http://localhost:5173` only.
All errors are JSON `{ "error": string }` with 400/404/500 as appropriate.
Validation is Zod (`apps/api/src/validate.ts`).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | `{status:"ok", service:"vect3d-font-studio-api"}` |
| POST | `/projects` | Create project (Zod-validated `FontRecipe` without id/timestamps) |
| GET | `/projects` | List projects, newest first |
| GET | `/projects/:id` | Read one (404 if missing) |
| PATCH | `/projects/:id` | Partial update; all fields optional, no defaults |
| DELETE | `/projects/:id` | Delete project + its export rows (404 if missing) |
| POST | `/projects/:id/exports` | Compile formats synchronously; returns the finished job |
| GET | `/projects/:id/exports` | List export jobs for a project |
| GET | `/exports/:id` | Read one export job |
| GET | `/exports/:id/artifacts/:file` | Download a top-level artifact (traversal-guarded) |
| GET | `/exports/:id/artifacts/png/:file` | Download a PNG sprite from `png/` (Hono matches one segment) |
| POST | `/uploads` | Multipart `.ttf`/`.otf` → parsed glyphs, 201 |
| GET | `/uploads` | List uploads |
| GET | `/uploads/:id` | Read one upload |

**Export job states:** `queued` (declared but unused) → `running` →
`succeeded` | `failed`. The POST awaits the compile, so clients normally only
see the terminal state. A process restart converts stale `running` rows to
`failed` with “interrupted by server restart”.

**Security notes:** the artifact route resolves the requested path and rejects
anything outside the job directory using `path.relative` (works on Windows and
POSIX). The compiler is spawned with an argv array, no shell, a UUID temp dir,
a 30 s kill timer and `try/finally` cleanup.

---

## 11. Persistence and data model

```mermaid
erDiagram
  PROJECTS ||--o{ EXPORTS : "recipe_id"
  PROJECTS {
    text id PK
    text name
    text mode
    text grid_style "GridStyleDNA JSON, nullable"
    text glyphs "Record<string,GlyphPath> JSON"
    text glyph_overrides "Record<string,GridCell[]> JSON"
    text two5d "extrusion/bevel/taper JSON"
    text lighting "azimuth/elevation JSON"
    text materials "preset/params JSON"
    text export_formats "ExportFormat[] JSON"
    integer created_at
    integer updated_at
  }
  EXPORTS {
    text id PK
    text recipe_id FK
    text formats "ExportFormat[] JSON"
    text status
    text artifacts "manifest artifacts JSON, nullable"
    text error "nullable"
    integer created_at
    integer updated_at
  }
  UPLOADS {
    text id PK
    text file_name
    integer size_bytes
    integer glyph_count
    text glyphs "GlyphPath[] JSON"
    integer created_at
  }
```

- The schema is created idempotently by raw SQL in `apps/api/src/db/migrate.ts`
  (no generated migrations yet).
- JSON columns are stringified on write and parsed at the route boundary
  (`apps/api/src/lib/rows.ts`), so the API returns the shared types unchanged.
- Deleting a project also deletes its export rows, but not the artifact
  directories on disk. That is a small orphan-file risk worth cleaning up.

---

## 12. Determinism, security, performance

### Guarantees

| Guarantee | Mechanism | Enforcement |
| --- | --- | --- |
| No unseeded randomness | `mulberry32(fnv1a(...))` only | `bun run audit:random` |
| Same DNA → same glyphs | fixed fingerprint field order | unit tests deep-equal |
| Same recipe → same bytes | sorted glyphs/keys, fixed head timestamp, no clock | pytest determinism tests |
| Worker and main thread agree | `computeGrid` is pure, DOM-free | `computeGrid.test.ts` |
| No path traversal | `resolve` + `path.relative` guard | API test |
| No shell injection | strict `Bun.spawn(argv)` | code + tests |
| Bounded compile | 30 s timeout, kill, cleanup | code + tests |

### Performance budgets and a current Windows run

| Check | Budget | 2026-11-30 Windows run |
| --- | --- | --- |
| propagate + cellsToPath, 36 glyphs, res 20 | ≤ 1500 ms | mean 510 ms, max 711 ms |
| propagate + cellsToPath, 36 glyphs, res 32 | ≤ 2000 ms | mean 1223 ms, max 1424 ms |
| per-glyph cellsToPath + buildGlyph3D (worst) | ≤ 50 ms | 1.43 ms (`Q`), mean 0.32 ms |
| 300-dot grid walls | ≤ 3600 | 3600 (12/dot) |
| full export, 36 glyphs, 5 formats | ≤ 5000 ms | 1522 ms |
| peak RSS | < 1 GB | 83 MB |

The budgets carry roughly 2× headroom over the worst observed value because the
reference VM shares CPUs. Numbers vary by machine; use the budget, not the
sample, as the contract. The older README table was measured on the Linux
reference VM and is still useful as a second data point.

### Build output (current)

| Artifact | Size |
| --- | --- |
| `assets/index-*.js` | 609.81 kB (182.10 kB gzip) — over Vite’s 500 kB warning |
| `assets/gridWorker-*.js` | 79.00 kB |
| `assets/index-*.css` | 11.11 kB (3.00 kB gzip) |

The main bundle warning is real: the Studio, both labs and `opentype.js` are
eagerly imported. Route-level lazy loading and a separate upload chunk are the
obvious wins.

---

## 13. Findings and risks

Severity is about impact on a maintainer/user, not code elegance.

| # | Sev | Finding | Evidence | Recommendation |
| --- | --- | --- | --- | --- |
| 1 | **Fixed** | Windows artifact downloads returned 404 because the traversal guard compared against `jobDir + "/"` while `resolve()` returns backslashes | API test failed on Windows at `dl.status` before the fix; passes now | Keep `path.relative`; add a Windows CI matrix job |
| 2 | **Fixed** | Export failed on Windows because venv discovery only checked `.venv/bin/python` and fell back to `python3` | `ModuleNotFoundError: PIL` before fix; export tests pass now | Detect `Scripts/python.exe` on win32; allow `VECT3D_PYTHON` |
| 3 | High | UI export is disconnected from the API: the Export button downloads a recipe and prints a CLI command; `createExport` and project loading are unused | `ExportPanel.tsx`; `client.ts` exports unused functions | Add “Export with API” + project picker; show job status and downloads |
| 4 | Medium | Export POST is synchronous; a slow compile holds the request, and `queued` is never used | `routes/exports.ts` awaits `runCompile` | Add a job queue/worker or stream status; use `queued` |
| 5 | Medium | Main JS bundle is 610 kB and over the warning threshold | `bun run --filter @vect3d/web build` | Lazy-load labs/Studio sections; dynamic-import `opentype.js` in upload mode |
| 6 | Medium | No auth/rate limiting; CORS is one fixed origin; DB is a single local file | `apps/api/src/index.ts` | Explicitly local-only, or add auth + per-user storage before deployment |
| 7 | Low | Docs drift: `ARCHITECTURE.md` said grid engine imports only `shared`; `COMPILE.py` docstring said timestamp 0; PLAN/CHANGELOG still say “no git repo” | source vs docs | Corrected in this guide; update the remaining historical notes |
| 8 | Low | UI labels still say “Studio — Phase 3”, “Export — Phase 4” | `Studio.tsx`, `ExportPanel.tsx` | Replace phase labels with user-facing names |
| 9 | Low | Deleting a project leaves artifact directories on disk | `routes/projects.ts` deletes DB rows only | Remove `apps/api/data/exports/<project exports>` too |
| 10 | Low | Bun version drift: local 1.4.3, `packageManager`/CI 1.4.4 | `bun --version`; `package.json`; CI | Pin locally or relax the field; add an engine check |
| 11 | Low | E2E covers smoke + snapshots, not the full paint → export → download path promised in PLAN §5 | `apps/web/e2e` | Add an export/download E2E once the UI is wired |
| 12 | Low | `compile.py` imports Pillow and fontTools unconditionally, even when only one format is requested | module imports | Optional: lazy imports per format (minor startup win) |

### What is genuinely strong

- The **single `GlyphPath` contract** and the pure/DOM-free engine split are
  clean and well tested (engine tests are the bulk of the suite).
- **Determinism is designed in**, not bolted on: seeded RNG, fixed fingerprints,
  fixed font timestamps, sorted output, SHA-256 manifests.
- **Failure paths are considered**: compile timeout, cleanup, stale jobs, upload
  magic/size checks, traversal guard, Zod validation.
- **The worker boundary is honest**: the heavy function is pure and unit-tested;
  the worker is a thin wrapper; the hook has a main-thread fallback and a stale
  request guard.

---

## 14. Roadmap / first tasks

Ordered by leverage:

1. **Wire the UI to the existing export API**: “Export with API” on the Export
   panel, show job status, list/download artifacts.
2. **Project picker**: `GET /projects`, open a saved recipe into the store,
   update/delete. The client functions already exist.
3. **Lazy-load routes and `opentype.js`** to get the main bundle under the
   warning threshold.
4. **Background export** (queue + polling) so the request is not blocked and
   `queued` becomes meaningful.
5. **Windows CI job** for `typecheck`/`test` (the two portability fixes prove
   this matters).
6. **Cleanup on project delete** (artifact directories) and an orphan sweep.
7. **E2E export flow** once the UI is wired.

Stretch: hybrid mode (upload + grid edit), more seeds for DNA, per-glyph export
selection, font metrics controls (advance width, kerning), WebGL preview.

---

## 15. Verification and operations

### Setup

```bash
bun install

# Python compiler deps (Linux/macOS)
python3 -m venv .venv
.venv/bin/pip install -r workers/font-compiler/requirements.txt

# Windows
python -m venv .venv
.venv\Scripts\pip install -r workers/font-compiler/requirements.txt
```

The code now auto-detects `.venv/bin/python` (POSIX) or
`.venv\Scripts\python.exe` (Windows). Override with `VECT3D_PYTHON` if needed.

### Run

```bash
bun run dev:web        # Vite on http://localhost:5173
bun run dev:api        # Hono on http://localhost:3001
```

### Verify

```bash
bun run typecheck      # 5 workspaces, tsc --noEmit
bun run lint           # eslint .
bun run test           # bun test per workspace + Vitest in web
bun run audit:random   # must find no Math.random
bun run perf:grid      # 7 budget checks (needs Python deps)
bun run e2e            # Playwright (needs browsers + dev server)
bun run test:all       # typecheck && lint && test && audit:random && perf:grid
.venv/bin/python -m pytest workers/font-compiler/tests -q
```

On Windows use `.venv\Scripts\python.exe -m pytest ...`.

### Environment variables

| Variable | Used by | Default |
| --- | --- | --- |
| `VECT3D_PYTHON` | export runner, API compile, perf script | `.venv/.../python`, then `python3`/`python` |
| `VECT3D_DB` | API | `apps/api/data/vect3d.db` |
| `PORT` | API | `3001` |
| `VITE_API_URL` | web client | `http://localhost:3001` |

### Result of the 2026-11-30 verification

| Command | Result |
| --- | --- |
| `bun run typecheck` | 5/5 workspaces pass |
| `bun run lint` | clean |
| `bun run test` | 141 TypeScript tests pass (2 shared + 43 geometry + 70 grid + 9 web Bun + 9 web Vitest + 8 API) |
| `pytest` | 12 passed |
| `bun run perf:grid` | 7/7 checks pass |
| `bun run --filter @vect3d/web build` | succeeds; 609.81 kB main chunk warning |
| E2E | not re-run in this pass (Playwright browsers are a separate download) |

---

## 16. Onboarding checklist

- [ ] Read this guide, then open `project-map.html` for the visual version.
- [ ] Run the setup and verification commands above on your machine.
- [ ] Open `http://localhost:5173`, change Resolution 20 → 32, watch the
      “computing...” indicator; this exercises the worker path.
- [ ] Select a glyph in the alphabet grid, paint cells, reset the studio.
- [ ] Run `bun scripts/export-font.ts --outDir exports/Test` and inspect the
      five formats + `manifest.json`.
- [ ] Start the API, save a project, and `GET /projects` to see the persisted
      recipe.
- [ ] Read `packages/grid-font-engine/src/propagate.ts` and
      `cellsToPath.ts` — they are the heart of the generator.
- [ ] Read `workers/font-compiler/compile.py` before changing export formats.
- [ ] Pick one roadmap item and add a test at the same layer as the change.

---

## 17. Document index

| Document | Purpose |
| --- | --- |
| [`PROJECT-GUIDE.md`](PROJECT-GUIDE.md) | This guide: system model, flows, risks, onboarding |
| [`project-map.html`](project-map.html) | Visual, self-contained diagrams of the same system |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Short architecture summary |
| [`adr/0001-pure-engines-and-subprocess-compiler.md`](adr/0001-pure-engines-and-subprocess-compiler.md) | Why the engines and compiler are split this way |
| [`../PLAN.md`](../PLAN.md) | Original phased spec and build log |
| [`../CHANGELOG.md`](../CHANGELOG.md) | Phase-by-phase history |
| [`../README.md`](../README.md) | Quickstart and scripts |
