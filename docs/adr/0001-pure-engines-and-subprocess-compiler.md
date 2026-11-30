# ADR-0001: Pure TypeScript engines + a Python subprocess compiler

**Status:** Accepted
**Date:** 2026-11-30
**Deciders:** Project maintainers
**Related:** [`../PROJECT-GUIDE.md`](../PROJECT-GUIDE.md),
[`../ARCHITECTURE.md`](../ARCHITECTURE.md), [`../../PLAN.md`](../../PLAN.md)

## Context

Vect3D Font Studio must let a browser user generate 36 glyphs from a grid,
edit them, preview a 2.5D extrusion, and export real fonts (OT-SVG, COLRv1,
woff2, sprites). Three forces dominate the design:

1. **Responsiveness.** A full-alphabet propagation costs hundreds of
   milliseconds. It cannot block slider dragging or painting.
2. **Determinism.** The product promise is that the same style produces the
   same glyphs and byte-identical artifacts. Hidden randomness or timestamps
   break that promise.
3. **Font-format maturity.** Authoring COLRv1, SVG-in-OpenType, woff2 and
   correct contour winding is far more reliable with Python’s `fontTools` than
   with hand-written JavaScript.

The repository is a Bun workspace with a React/Vite web app, a local Bun/Hono
API, and shared TypeScript types. The question is where geometry, glyph
generation and font compilation should live.

## Decision

1. **Keep all glyph geometry and generation in pure TypeScript packages.**
   - `packages/shared` is types only.
   - `packages/geometry-engine` owns normalization, extrusion, normals, boolean
     merge, upload parsing and material shading. It imports `bezier-js`,
     `clipper2-ts` and `opentype.js`, and **no DOM**.
   - `packages/grid-font-engine` owns grids, cells, DNA extraction,
     propagation, skeletons, seeded RNG and cells→path. It depends on
     `shared` and `geometry-engine` (both pure).
   - Both engines run unchanged on the main thread, in a Web Worker, and under
     `bun test`.
2. **Keep the browser state minimal.** Zustand holds only inputs (mode, DNA,
   view, material, selection, overrides, uploaded glyphs). Cells and outlines
   are derived, debounced 200 ms and computed in a Web Worker with a
   main-thread fallback and a stale-request guard.
3. **Compile fonts out of process.** The web runner and the API spawn
   `workers/font-compiler/compile.py` with a strict argv array (no shell), a
   UUID temp directory, a 30 s timeout and guaranteed cleanup. The compiler
   validates the recipe, fixes winding, builds the fonts with `fontTools`, and
   writes a SHA-256 manifest.
4. **Persist through a local API.** Bun + Hono + Drizzle + `bun:sqlite` stores
   projects, export jobs and uploads as JSON columns that mirror the shared
   types. Export is synchronous in the current phase.

## Options considered

### Option A: Everything in the browser (JS/WASM font writer)

| Dimension | Assessment |
| --- | --- |
| Complexity | High for COLRv1/SVG tables and winding |
| Cost | No server; smaller deployment surface |
| Scalability | Excellent (static site) |
| Team familiarity | TypeScript only |
| Risk | Font correctness and format coverage |

**Pros:** one runtime, offline export, no subprocess.
**Cons:** the JS/OpenType tooling is less complete than `fontTools`; reproducing
byte-deterministic COLRv1 + SVG + woff2 would be a project in itself; WASM
`fontTools` is heavy and still needs a Python build.

### Option B: Server-only generation (thin client)

| Dimension | Assessment |
| --- | --- |
| Complexity | Medium |
| Cost | Server CPU for every slider change |
| Scalability | Poor for interactive editing |
| Team familiarity | Mixed |
| Risk | Latency and load |

**Pros:** one implementation of the engine.
**Cons:** a slider drag would round-trip; the browser already has the CPU; the
product would not work offline.

### Option C: Pure TS engines in the browser + Python only for compilation (chosen)

| Dimension | Assessment |
| --- | --- |
| Complexity | Medium; two runtimes but a clear seam |
| Cost | Zero server for editing; Python only on export |
| Scalability | Editing scales with the client; export is bounded |
| Team familiarity | TS for product, Python for fonts |
| Risk | Cross-runtime recipe contract |

**Pros:** instant local preview, worker-friendly pure functions, reliable font
output, a small recipe JSON as the only cross-runtime contract.
**Cons:** two toolchains to install; the recipe must be validated on both sides;
Python startup adds ~1 s to exports.

## Trade-off analysis

The decisive trade-off is **font correctness vs runtime simplicity**. The
project’s value is the generated font, not the novelty of writing a font
serializer. `fontTools` already handles COLRv1 paint formats, SVG documents,
woff2/brotli, glyf winding and fixed timestamps; duplicating that in TypeScript
would delay the product and add a large correctness surface. Keeping the
interactive geometry in TypeScript preserves the responsiveness that makes the
studio usable.

The chosen seam — a validated `recipe.json` + argv + manifest — is also the
easiest part to replace later. If a WASM compiler becomes viable, only the
export runner changes; the engines and UI stay.

## Consequences

**Easier**

- Unit-testing geometry without a browser or Python.
- Offloading recalculation to a worker without changing engine code.
- Adding a new export format inside `compile.py` without touching the UI.
- Reproducing bugs from a recipe JSON + manifest hash.

**Harder**

- Every developer needs Bun **and** Python + fontTools/Pillow/brotli.
- The same contract is validated twice (Zod in the API, Python in the
  compiler). They must stay in sync.
- Export adds process-start overhead and requires platform-specific venv
  discovery (POSIX vs Windows), now handled by `VECT3D_PYTHON` and
  `Scripts/python.exe` detection.
- The current synchronous API export can block a request for seconds.

**To revisit**

- Replace synchronous export with a queue/worker and meaningful `queued` /
  progress states.
- Decide whether hybrid mode (upload + grid edit) changes the recipe contract.
- Add a Windows CI job so the portability fixes stay fixed.
- Consider lazy-loading the upload parser so `opentype.js` leaves the initial
  bundle.

## Action items

1. [x] Keep `shared` types-only; keep both engines DOM-free.
2. [x] Run all heavy alphabet recalculation through `computeGrid` (worker +
   fallback).
3. [x] Spawn the compiler with strict argv, timeout and cleanup.
4. [x] Make exports deterministic and publish a SHA-256 manifest.
5. [ ] Wire the existing `POST /projects/:id/exports` route into the UI.
6. [ ] Add background export / job progress.
7. [ ] Add Windows to CI.
