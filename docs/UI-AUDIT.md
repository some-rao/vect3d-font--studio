# UI & Feature Audit

Audit date: 2026-12-01. Scope: `apps/web` (Studio, Grid Lab, Geometry Lab) plus the
parts of `workers/font-compiler` that determine what an export actually contains.
This is an audit of what exists and how well it works — the forward-looking roadmap
lives in [`IMPROVEMENTS.md`](IMPROVEMENTS.md).

## Layout and navigation

| Area | Status | Notes |
|---|---|---|
| Three pages, one shell | Done | `App.tsx`: sticky header, product mark, tab nav, per-tab hint. |
| Deep links / back button | Done | Hash routing (`#/studio`, `#/grid`, `#/geometry`); no router dependency. |
| Shared state across pages | Done | One Zustand store, so DNA / view / material / uploads carry between pages. |
| Page headers and sectioning | Done | `ui/PageHeader`, `ui/Panel`, `ui/Slider`, `ui/Segmented`, `ui/Badge`, `ui/Button`. |
| Responsive layout | Partial | Studio keeps a controls sidebar from `lg` and adds the alphabet/export rail from 1400 px; Grid and Geometry Labs add their inspector rails from `xl`/`lg`. Below those widths the columns stack. Canvases shrink via `max-w-full`, so very narrow screens show small glyphs; there is no touch-specific layout yet. |

## Studio

| Feature | Status | Notes |
|---|---|---|
| Grid DNA controls | Done | Topology, merge mode, resolution, cell gap, corner radius, stem thickness, crossbar. Disabled in upload mode with an explanation. |
| Paint cells | Done | `GridBuilderCanvas`: click toggles, drag paints in the starting mode, pointer capture + `onLostPointerCapture`, bounds guard. Optimistic redraw tracks the pointer. |
| Per-glyph overrides | Done | Overrides survive DNA changes except `resolution` (cell indices become invalid; store clears them, covered by `tests/store.test.ts`). "Reset glyph" returns the glyph to the DNA. |
| Alphabet picker | Done | 6×6 canvas, click to select; selection ring. |
| Specimen | Done | 2.5D chrome preview of the selected glyph with live view/material. |
| Upload a font | Done | `.ttf`/`.otf`, parsed with `opentype.js`, 5 MB cap; empty-state when no font is loaded. |
| Materials + light | Done | Five presets, light orb (azimuth/elevation), extrusion pad, sliders. |
| Export | Done | Saves/updates the project on the API, compiles all five formats, lists artifacts with download links. Client-side `recipe.json` + `sprite.svg` download remains as an offline fallback. Errors distinguish "API not reachable" from API errors. |
| Status feedback | Done | "Ready" / "Recomputing alphabet…" badge driven by the worker. |

## Grid Lab

| Feature | Status | Notes |
|---|---|---|
| DNA editing | Done | Same controls as Studio, same store — experiments carry over. |
| Whole-alphabet propagation | Done | 36 glyphs via the worker with the busy badge. |
| Extract DNA | Done | Measures a DNA from the built-in H + O seeds and applies it. |
| Inspect one glyph | Done | Flat outline (no 2.5D) + cell/subpath counts. |
| Override awareness | Done | Shows how many glyphs are hand-painted and explains how to reset. |

## Geometry Lab

| Feature | Status | Notes |
|---|---|---|
| Large 2.5D preview | Done | Shares `render2D` with the Studio. |
| Materials gallery | Done | All five presets + wireframe, same glyph and view. |
| Extrusion controls | Done | Depth, bevel, taper, solid/wireframe. |
| Light controls | Done | Orb + azimuth/elevation sliders. |
| Upload + glyph picker | Done | Uploaded glyphs merge with two built-in samples. |
| Halftone performance | Fixed | Halftone dots were scanned over the whole canvas per wall; now clipped to each wall's screen bbox (`render2D.ts`). |

## Grid performance

The grid builder used to pay a full A–Z propagation (~420 ms) on every painted cell.

| Change | Effect |
|---|---|
| `mergeBoolean` identity fast path for square/dot lattices (`packages/grid-font-engine/src/cells.ts`) | Full 36-glyph propagate at res 20: **420 ms → 92 ms**. The polygon union is skipped when cell size exceeds `2 × SNAP_TOL`; triangle keeps the union path because its stamps only cover half a cell. |
| Split DNA from overrides (`computeGrid.ts`, `gridWorker.ts`, `useGridComputation.ts`) | DNA changes propagate in a worker after a 120 ms debounce; a paint stroke applies overrides and re-outlines **only the edited glyph** on the main thread (~0.6 ms). |
| Cached lattice + batched fill (`GridBuilderCanvas.tsx`) | Lattice rendered once into an offscreen canvas; each stroke is one `drawImage` + one fill path. |

Measured in Chromium (1440×1000) with a 16-cell drag:

| Scenario | Frames | Worst frame gap | Frames > 50 ms |
|---|---|---|---|
| Hover control (no painting) | 50 | 17 ms | 0 |
| Painting 16 cells | 65 | 50 ms | 1 |
| Resolution slider 20 → 32 | 144 | 117 ms | 1 |

Painting is a single dropped frame per stroke, not per cell. The 117 ms frame is the
main thread applying the worker result and outlining all 36 glyphs at the new
resolution; it happens once after the debounce, with the busy badge visible.

## What the exported font actually is

These are intentional current limits, not UI bugs, but the UI should not imply
otherwise.

| Limit | Evidence | Consequence |
|---|---|---|
| Every glyph advances `1000`, LSB `0` | `workers/font-compiler/compile.py:369` | Exported text is monospaced and collides; there is no metrics panel or kerning. |
| Single flat fill `#111827` | `compile.py:42`, `buildCOLR` at `compile.py:386` | The 2.5D look, lighting and materials are preview-only; COLRv1 is a solid-colour layer, and `glyf` outlines are the same flat shape. |
| 36 glyphs only | `compile.py` glyph map, `computeGrid.GRID_GLYPHS` | No lowercase, punctuation, space or accents; a sentence cannot be set. |
| No undo / no persistence | no `undo`/`localStorage`/IndexedDB in `apps/web/src` | Refreshing loses work; painting has no undo. |
| No type tester | no text input in `apps/web/src` | Spacing and rhythm can only be judged glyph-by-glyph. |
| No project load/restore UI | `api/client.ts` has `getProjects`/`getProject`; ExportPanel only creates/updates | Saved projects can be created but not reopened from the UI. |
| No ZIP bundle | `ExportPanel` downloads files individually | No single-package export or specimen page. |
| No browser-side font compiler | client download is `recipe.json` + `sprite.svg` only | Compiling real fonts requires the API/Python server. |

## Accessibility and input

| Area | Status | Notes |
|---|---|---|
| Canvas labels | Done | Every canvas has `aria-label`; nav uses `aria-current`. |
| Keyboard painting | Missing | The grid builder and light orb are pointer-only. Add arrow-key cursor + space/enter toggle. |
| Live regions | Done | Status badges use `role="status"` / `aria-live`. |
| Focus visibility | Partial | Relies on browser defaults; custom buttons do not define a focus ring beyond the default outline. |
| Colour contrast | Good | Slate-900 on white, slate-600 secondary text. |

## Verification

Run from the repo root:

```bash
bun run typecheck
bun run lint
bun run test          # Bun + Vitest suites
bun run e2e           # Playwright: 8 tests, including a paint test and 2 snapshots
bun run --filter @vect3d/web build
```

Current results: typecheck and lint clean; unit tests pass; all 8 e2e tests pass on
Chromium; production build succeeds (625 kB main chunk — the bundle-size warning is
expected because the engines and `opentype.js` ship in the main chunk).

Snapshot baselines are committed per platform (`-linux.png` for CI, `-win32.png` for
local Windows runs). The two are not byte-identical: the same paths rasterize with
sub-pixel antialiasing differences (<0.05% of pixels, max channel delta 7/255).
