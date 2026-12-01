# Vect3D Font Studio

[github.com/some-rao/vect3d-font--studio](https://github.com/some-rao/vect3d-font--studio)

A browser-based 2.5D vector font creation studio. Design a font on a grid
(dot / square / triangle), extract its style DNA from seed glyphs, propagate
it across A–Z + 0–9, preview it with 2.5D extrusion, lighting and materials,
and export real fonts (OT-SVG `.otf`, COLRv1 `.ttf` / `.woff2`) plus sprites.

Full spec: [`PLAN.md`](PLAN.md). Architecture notes: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
Changelog: [`CHANGELOG.md`](CHANGELOG.md).

New here? Start with the **[project guide](docs/PROJECT-GUIDE.md)** (how the
whole system fits together, pipelines, API, findings) or open the
**[visual project map](docs/project-map.html)** in a browser for the diagrams.
Architecture decision record: [`docs/adr/0001`](docs/adr/0001-pure-engines-and-subprocess-compiler.md).
How the current UI and features actually hold up: [`docs/UI-AUDIT.md`](docs/UI-AUDIT.md);
what to build next: [`docs/IMPROVEMENTS.md`](docs/IMPROVEMENTS.md).

## Quickstart

```bash
bun install            # Bun 1.4.4; Python 3.12 for the font compiler
bun run dev:web        # Vite dev server for apps/web → http://localhost:5173
bun run dev:api        # Hono API → http://localhost:3001
```

Export a font from the command line (no UI needed):

```bash
bun scripts/export-font.ts --outDir exports/MyFont
# all 36 glyphs (A–Z + 0–9), all 5 formats, from the default grid DNA
bun scripts/export-font.ts --outDir exports/MyFont --formats ot-svg-otf,colrv1-ttf
bun scripts/export-font.ts --recipe recipe.json --outDir exports/MyFont
```

## Layout

```
apps/web/                  Vite + React 19 + TS + Tailwind v4 + Zustand
  src/studio/              Zustand store, canvas renderer, controls, export panel
  src/studio/workers/      computeGrid (pure) + gridWorker (Vite Web Worker)
  src/pages/               Studio (default tab), GridLab, GeometryLab
  e2e/                     Playwright smoke + visual snapshot specs
apps/api/                  Bun + Hono + bun:sqlite + Drizzle (projects, exports, uploads)
packages/shared/           TYPES ONLY — imported by everyone, no runtime code
packages/geometry-engine/  Pure TS 2.5D math (normalize, extrude, normals, merge, upload, materials)
packages/grid-font-engine/ Pure TS grids, style DNA, propagation (Worker-safe)
workers/font-compiler/     Python + fontTools compiler (OT-SVG, COLRv1, woff2, sprites)
scripts/                   export-font.ts (CLI), perf-grid.ts (perf budgets)
```

## Scripts

| Script                 | What it does                                                             |
| ---------------------- | ------------------------------------------------------------------------ |
| `bun run dev:web`      | Vite dev server for the Studio UI                                        |
| `bun run dev:api`      | Hono API on http://localhost:3001                                        |
| `bun run typecheck`    | `tsc --noEmit` in every workspace (incl. the Playwright specs)           |
| `bun run test`         | `bun test` in every workspace + Vitest store tests in the web app        |
| `bun run lint`         | ESLint over the whole repo                                               |
| `bun run audit:random` | Fails if any `Math.random` appears in `packages/`, `apps/` or `workers/` |
| `bun run perf:grid`    | 7 perf + memory checks with budgets (see below)                          |
| `bun run test:all`     | `typecheck && lint && test && audit:random && perf:grid` (fail-fast)     |
| `bun run e2e`          | Playwright smoke + visual snapshot specs (starts the dev server itself)  |

## How the Studio stays responsive

Every DNA change re-propagates all 36 glyphs, which costs ~400–750 ms —
too slow to run on the UI thread while dragging a slider. Since Phase 6 the
recalculation is debounced 200 ms and offloaded to a Web Worker:
`computeGrid` (pure, DOM-free, unit-tested) runs in `gridWorker`, the
`useGridComputation` hook posts DNA + overrides to it and ignores stale
results by request id, and the Studio shows a small "computing…" indicator
while a recompute is in flight. If workers are unavailable it falls back to
the main thread, and the first paint still computes synchronously so the
Studio never mounts empty. GridLab keeps its main-thread calculation (lab
page, no change).

## Performance budgets (measured on the reference VM: 1.5 shared CPUs, 6 GB RAM)

| Check                                                  | Measured                       | Budget              |
| ------------------------------------------------------ | ------------------------------ | ------------------- |
| propagate + cellsToPath, 36 glyphs, res 20             | ~420 ms mean, ~820 ms max      | ≤ 1500 ms           |
| propagate + cellsToPath, 36 glyphs, res 32             | ~755 ms mean, ~775 ms max      | ≤ 2000 ms           |
| per-glyph cellsToPath + buildGlyph3D, worst            | 0.76 ms                        | ≤ 50 ms (plan §6.1) |
| 300-dot grid extrusion                                 | 3600 walls (12/dot), monotonic | ≤ 3600 walls        |
| full export compile pass (36 glyphs, 5 formats)        | ~480 ms                        | ≤ 5000 ms           |
| peak RSS (max-res propagate + extrude all 36 + export) | ~80 MB                         | < 1 GB              |

Budgets carry ~2× headroom over the worst observed value, not the mean,
because shared-CPU timings are noisy. Run them with `bun run perf:grid`.

## E2E + visual snapshots

`apps/web/e2e/` holds two Playwright specs (7 tests): `smoke.spec.ts` covers
the Studio mounting as the default tab, alphabet click-to-select, a DNA
slider driving a worker recompute (waits for "computing…" to appear and
clear — no fixed sleeps), the Export panel's five format checkboxes, and the
GridLab / GeometryLab tabs; `snapshots.spec.ts` captures the hero specimen
and the alphabet grid as named screenshots. Baselines live in
`apps/web/e2e/snapshots.spec.ts-snapshots/` (generated on linux, 2026-11-30).
If a snapshot is missing, Playwright writes it and the test fails once; the
next run compares against it. CI runs the suite in the `playwright` job
(`.github/workflows/ci.yml`), installing the chromium build first.

## Rules that matter

- **One glyph format:** every mode normalizes to the canonical `GlyphPath`
  AST (1000 UPEM, y-up, baseline = 0). See `packages/shared/src/types/glyph.ts`.
- **Zero `Math.random`:** all randomness is seeded (`mulberry32(fnv1a(...))`).
  Enforced by `bun run audit:random` (Phase 6 gate).
- **Package boundaries:** `shared` ← everyone; `geometry-engine` imports
  `shared` + `bezier-js` + `clipper2-ts` + `opentype.js`, never the DOM;
  `grid-font-engine` imports `shared` only.
- **Spawn safety:** the font compiler is invoked with strict argv arrays,
  UUID temp dirs, a 30 s timeout and guaranteed cleanup — never through a shell.

## Known limitations

- **Playwright on this VM:** the browser download was blocked in Phase 3
  (egress-proxy timeout, `Failed to download Chrome for Testing 159.0.8154.6`),
  so the specs were written but unrunnable here. On 2026-11-30 the download
  succeeded and the full suite runs here (7/7 green). If the download is
  blocked again, CI is the verification route.
- **Memory:** the plan's "8 GB memory smoke test" is the target machine's
  RAM. This VM has 6 GB, so the asserted budget is peak RSS < 1 GB
  (measured ~80 MB).
- **Export API is synchronous:** `POST /exports` compiles and returns the
  finished job; there is no background worker yet (Phase 5).
- **Snapshots are platform-specific:** baselines are linux; a macOS/Windows
  run generates its own set on first run.

## Phases (see PLAN.md §5 for gates)

0. Foundation · 1. Geometry Engine · 2. Grid Font Engine · 3. Studio UI ·
4. Export Pipeline · 5. API + Persistence · 6. Hardening + Perf · 7. E2E + Launch
