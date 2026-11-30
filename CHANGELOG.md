# CHANGELOG — Vect3D Font Studio

All phases built phase-by-phase against the gates in `PLAN.md` §5. Gate
numbers are the ones recorded at build time; see `PLAN.md` (SYSTEM
CORRECTIONS) for deviations found per phase.

## 2026-11-25 — Phase 0: Foundation

Monorepo scaffold (Bun workspaces), shared types, eslint/prettier, CI,
README + `docs/ARCHITECTURE.md`. Gate green: typecheck 0 errors, 6 smoke
tests pass, lint 0, `audit:random` 0; web builds (Vite 7.3.8); API `/health`
verified live.

## 2026-11-25 — Phase 1: Geometry Engine

`normalizeTo1000`, `extrudeWalls`, `normals`, `merge` (clipper2-ts),
`upload` (opentype.js, magic + 5 MB checks), `materials` (5 presets);
GeometryLab demo page. 43 tests pass, coverage 93% lines / 96% funcs,
typecheck/lint/build green.

## 2026-11-26 — Phase 2: Grid Font Engine

Seeded RNG (mulberry32/fnv1a), square/dot/triangle grids, `extractDNA` from
H+O seeds, 36 hand-authored A–Z+0–9 skeletons, `propagate`, `cells` /
`cellsToPath`; GridLab demo page. 66 tests pass, coverage 96–100% lines per
file, typecheck/lint/build/`audit:random` green, propagate + outline for 36
glyphs in ~570 ms.

## 2026-11-26 — Phase 3: Studio UI

Zustand store, shared 2D canvas renderer, LeftControlPanel (mode switch,
grid controls, 2.5D sliders, material presets, Light Orb, Extrusion
Joystick), HeroSpecimen, GridBuilderCanvas (paint), AlphabetGrid (6×6),
Studio as the default tab with Grid/Geometry labs reachable. Gate green:
113 bun tests + 9 Vitest store tests pass, typecheck/lint/build/
`audit:random` green, propagate + outline 36 glyphs ~690 ms, 0 non-finite
values. Playwright: the smoke spec + config were written but the browser
download timed out through the VM egress proxy, so the E2E gate could not
run here (see Phase 7, where this changed).

## 2026-11-26 — Phase 4: Export Pipeline

`workers/font-compiler/compile.py` (OT-SVG `.otf`, COLRv1 `.ttf`, `.woff2`,
SVG sprite, PNG sprites; deterministic, byte-identical re-compiles),
`export-runner.ts` (Bun.spawn, strict argv, UUID temp dir, 30 s timeout),
ExportPanel, `scripts/export-font.ts` CLI. End-to-end export of the 36-glyph
default DNA verified: 40 artifacts, 109,297 bytes. Gate green: 117 bun tests

- 9 Vitest + 12 pytest, typecheck/lint/build/`audit:random` green.

## 2026-11-27 — Phase 5: API + Persistence

Hono API (port 3001) + Drizzle/bun-sqlite (projects/exports/uploads),
Zod validation, projects CRUD, exports (synchronous compile, artifact
downloads with a traversal guard), uploads (multipart `.ttf`/`.otf`, 5 MB +
magic checks), typed web client + "Save project to API" button. Gate green:
124 bun tests (incl. 8 api tests) + 9 Vitest + 12 pytest,
typecheck/lint/build/`audit:random` green; live end-to-end verified
(health, project create, export succeeded, `.otf`/`.svg` downloads 200,
upload 201).

## 2026-11-27 — Phase 6: Hardening + Perf

Debounced (200 ms) A–Z recalculation offloaded to a Web Worker
(`computeGrid` pure/DOM-free, `gridWorker` thin wrapper,
`useGridComputation` hook with main-thread fallback + stale-result guard;
first paint still synchronous; "computing…" indicator in the Studio).
`scripts/perf-grid.ts` + `perf:grid` (7 checks), bun perf test,
`test:all` runs typecheck && lint && test && `audit:random` && `perf:grid`
fail-fast, CI runs `test:all` + pytest. Measured on the reference VM:
propagate res 20 ~390 ms / res 32 ~750 ms, per-glyph worst 0.5 ms vs the
§6.1 50 ms budget, 300-dot grid 3600 walls (12/dot, monotonic), full export
pass ~500 ms, peak RSS ~80 MB. Gate green: 132 bun tests + 9 Vitest +
12 pytest, typecheck/lint/build/`audit:random` green, `perf:grid` 7/7,
`test:all` green; web build emits the worker as a separate chunk (79 kB).

## 2026-11-30 — Phase 7: E2E + Launch

Playwright E2E: `apps/web/e2e/smoke.spec.ts` (5 tests — Studio mounts as
the default tab, alphabet click-to-select, a DNA slider driving a worker
recompute with an explicit wait on the "computing…" indicator, Export panel
formats, GridLab/GeometryLab tabs) and `apps/web/e2e/snapshots.spec.ts`
(2 tests — hero specimen and alphabet grid as named screenshots, baselines
in `apps/web/e2e/snapshots.spec.ts-snapshots/`, generated on linux).
**The Phase 3 block is gone: the browser download succeeded on this VM on
2026-11-30, and the full suite runs here — 7/7 green in ~21 s.** A CI
`playwright` job was added (`.github/workflows/ci.yml`): install deps,
install the chromium build (`--with-deps chromium`), run `bun run e2e`.
README rewritten for the finished project; this CHANGELOG created. The
project directory is not a git repository, so CI cannot run until it is
initialized and pushed to GitHub — not done here, by design. Gate green:
`test:all` (typecheck, lint, 132 bun tests, `audit:random`, `perf:grid`
7/7), 9 Vitest, 12 pytest, web build, E2E 7/7.
