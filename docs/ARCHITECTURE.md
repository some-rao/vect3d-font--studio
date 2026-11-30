# Vect3D Font Studio — Architecture

Full spec: [`../PLAN.md`](../PLAN.md). This file is the short version.

## Shape

Bun monorepo (`apps/*` + `packages/*` workspaces). Three runtimes on purpose:

- **TypeScript (Bun)** — web app, API, and both engines.
- **Python (fontTools)** — the font compiler worker, spawned by the API via
  `Bun.spawn` with a strict argv array, UUID temp dir, and guaranteed cleanup.
- **Browser** — the studio UI renders 2.5D glyphs on a 2D canvas.

## The one glyph format

Everything normalizes to `GlyphPath` (`packages/shared/src/types/glyph.ts`):
contours of `M` / `L` / `C` / `Q` / `Z` commands in a 1000 UPEM box,
y-up, baseline = 0. Grid mode builds it from cells; upload mode parses it
out of a font file with opentype.js. The 2.5D view (`Glyph3D`: outline +
walls + per-wall normals) is derived from it, never stored separately.

## The two engines

- `geometry-engine` — pure TS, zero DOM, Worker-safe. Normalization,
  extrusion (walls, bevels, perspective taper), light-relative normals,
  boolean merge (clipper2-ts), upload parsing, material presets.
- `grid-font-engine` — pure TS, imports `shared` + `geometry-engine`. Grid stamping
  (dot / square / triangle), discrete vs boolean merge, style-DNA
  extraction from H + O seeds, propagation across A–Z + 0–9 via hand-authored
  parametric skeletons, seeded RNG only.

## Style DNA loop

`extractDNA(H, O)` → `GridStyleDNA` → `propagate(dna)` → 36 glyphs →
`cellsToOutline` → `GlyphPath`. Any DNA change re-renders all generated
glyphs; manual edits live separately in `FontRecipe.glyphOverrides`.

## Determinism

Zero `Math.random` anywhere. Seeded RNG: `mulberry32(fnv1a(string))`.
`propagate(dna)` called twice must be deep-equal. Enforced repo-wide by
`bun run audit:random` (Phase 6).

## Package boundaries (enforced by imports)

- `shared` ← imported by everyone. Types only, no runtime code.
- `geometry-engine` ← `shared`, `bezier-js`, `clipper2-ts`, `opentype.js`.
- `grid-font-engine` ← `shared`, `geometry-engine` (union/snap, polygon ↔ glyph path).
- `api` ← `shared` + spawns `workers/font-compiler/compile.py`.
- `web` ← `shared` + both engines.

## Verification

Every phase has a gate (PLAN.md §5). Phase 0: `bun install` +
`bun run typecheck` + `bun test` + `bun run lint`. Later phases add
`pytest`, Vitest, Playwright, and `bun run test:all`.
