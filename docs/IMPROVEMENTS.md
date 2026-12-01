# Vect3D Font Studio — Improvement Roadmap

Research pass: 2026-11-30. Based on reading this repo plus external sources listed at the
bottom. Ordered by impact per week of work, not by novelty.

## TL;DR — five bets

1. **Finish the export loop.** The UI still downloads `recipe.json` + `sprite.svg` and
   prints a CLI command. The API can already compile real fonts. Wire it, then add ZIP +
   progress + artifact downloads.
2. **Add metrics, spacing and kerning.** Today every glyph is exported with advance width
   `1000` and LSB `0` (`workers/font-compiler/compile.py:369`). That is the difference
   between a pattern generator and a usable font.
3. **Export the 2.5D identity into the font.** The compiler writes a flat `#111827` fill
   and ignores `two5D`, `lighting` and `materials` entirely. COLRv1 layers + gradients can
   make the exported font actually look like the studio.
4. **Go local-first behind seams.** IndexedDB for recipes, OPFS for artifacts, a
   `CompilerAdapter` that can be Python-over-HTTP now and Rust/WASM later. Do not rewrite
   the compiler to get local-first; build the storage and export pipeline first.
5. **Make quality visible.** Run Fontspector (Rust/WASM, successor to FontBakery) on
   exported artifacts in-app and in CI. Trust is a feature for a font tool.

## What the ecosystem says

| Finding | Evidence | Implication for Vect3D |
|---|---|---|
| Browser font editors normally use a JS client + a local Python font server | Fontra: JavaScript client, Python/aiohttp + fontTools server, export via fontmake/fontc | The current split is normal, not a smell. Don't rewrite for purity. |
| `fontc` 2.x is a Rust compiler, but TT-flavoured only and source-oriented | fontc release notes: no CFF/OTF, no static instances from VF; inputs are DesignSpace/UFO/Glyphs/Fontra | Not a drop-in replacement for `compile.py`. For a custom recipe compiler, use `write-fonts` as a library. |
| `write-fonts` is the Rust building block for arbitrary OpenType tables | docs.rs/write-fonts: types for writing/modifying OpenType tables, used by fontc | A future browser compiler should be `write-fonts` + a WOFF2 encoder + a rasterizer, not `fontc`. |
| Font QA is already available as WASM | Fontspector has a `fontspector-web` crate and a public browser version; no uploads | Add in-app validation without a server. |
| `opentype.js` v2 reads modern tables but writing is still limited | Reads COLRv0/CPAL, variable fonts, SVG tables; writing is CFF1 only, no variable writing, no WOFF2 | TS can produce a plain CFF `.otf`. COLRv1/WOFF2 still need Python or Rust/WASM. |
| WebGPU now ships in all major engines, with OS gaps | Chrome/Edge 113+, Safari 26, Firefox 141 (Windows first); Linux/Android partial | A 3D renderer upgrade is viable, but must fall back to Canvas 2D/WebGL2. |
| Local-first storage has a clear tiering | IndexedDB universal; OPFS for large/binary blobs; SQLite WASM only when relations/queries justify it | Use IndexedDB for recipes/metadata and OPFS for artifact blobs. Skip SQLite WASM for now. |
| File System Access pickers are Chromium-only | Firefox/Safari ship OPFS but no `showSaveFilePicker` | "Save to folder" is an enhancement; download/Blob must remain the default path. |
| Real shaping is available in the browser | `harfbuzzjs` (HarfBuzz compiled to WASM) | A type tester can shape ligatures/kerning exactly, not just draw per-glyph. |
| Desktop Python sidecars are a solved pattern | Tauri v2 `externalBin` + PyInstaller/Nuitka sidecar examples | If full-fidelity local export is a goal, a Tauri build is a lower-risk path than a from-scratch WASM compiler. |

## 1. Functional gaps to close first

### 1.1 Wire the export UI (done — ZIP still open)

Current state:

- `ExportPanel.tsx` now saves/updates the project, calls `createExport`, and lists
  artifacts with download links; `recipe.json` + `sprite.svg` remain an offline fallback.
- Still missing: ZIP bundle, compile progress, artifact persistence.

Do:

- Add ZIP download (`fflate`) containing fonts, sprites, `manifest.json`, `specimen.html`,
  `LICENSE`/OFL text and a README.
- Show progress and keep the artifact list after navigation.

Acceptance: a first-time user clicks Export and gets real `.otf/.ttf/.woff2` files plus a
single ZIP without touching a terminal.

### 1.2 Metrics, spacing and kerning (highest product impact)

Current state: `compile.py` sets every glyph's advance to `1000` and LSB to `0`. Text set in
the exported font will look monospaced and collide.

Do:

- Compute per-glyph ink bounds from `GlyphPath`; derive LSB/RSB; set advance = ink width +
  sidebearings.
- Expose sidebearings and advance in a metrics panel; store them in `FontRecipe`.
- Auto-space by style class (round, straight, diagonal) so `H`, `O`, `A` get sensible
  sidebearings; allow manual overrides.
- Add a small kerning model: derive candidate pairs from skeleton geometry (`AV`, `To`,
  `Yo`, `LT`), allow manual pairs, export `kern` and/or GPOS `PairPos`.
- Set vertical metrics (`hhea` ascender/descender/lineGap) and `OS/2` values deliberately.

Acceptance: `AV`, `To`, `Yo` and a paragraph of mixed text look intentional; Fontspector has
no `hmtx`/metrics FAILs.

### 1.3 Type tester and proof sheet (1 week)

Current state: the hero specimen shows one glyph; there is no running text.

Do:

- Editable sample text with size, tracking, leading, alignment, light/dark and waterfall.
- Register the generated font via `@font-face` (Blob URL) so preview uses the real binary.
- Use HarfBuzz WASM only where DOM shaping is insufficient (custom canvas rendering,
  feature inspection); otherwise the browser's shaper is the honest preview.
- Add overlay/compare against a reference font, and a printable proof sheet.

Acceptance: a designer can judge rhythm and spacing without exporting.

### 1.4 Glyph coverage (1–2 weeks)

Current state: 36 glyphs (`A–Z`, `0–9`), single-character names, `cmap` contains only those.

Do:

- Add lowercase, space, punctuation, common accents and symbols.
- Build a Unicode-aware glyph map and missing-glyph policy.
- Keep skeletons deterministic; add golden tests per glyph.
- Show coverage in the UI ("36 / 200 planned").

Acceptance: the font can set a sentence, not just an alphabet.

### 1.5 Persistence, undo/redo and projects (1 week)

Current state: Zustand store is in-memory; no `localStorage`/IndexedDB anywhere in
`apps/web`; no undo.

Do:

- `ProjectStore` interface with `IndexedDbProjectStore` and `HttpProjectStore`.
- Autosave (debounced), project list, duplicate/rename/delete, import/export recipe.
- Command-stack undo/redo for DNA changes, cell overrides, metrics and view changes.
- Handle quota (`navigator.storage.persist()`, `estimate()`, `QuotaExceededError`) and
  offer a ZIP backup.

Acceptance: refresh never loses work; undo covers painting and DNA edits.

### 1.6 Export bundle and share (medium)

- ZIP everything with a `specimen.html` that uses the exported font.
- Optional File System Access "save to folder" with a download fallback.
- Content-addressed manifest (sha256 per artifact) so users can verify builds.

## 2. Differentiators

### 2.1 Export the 2.5D look as COLRv1 (creative moat)

This is the most distinctive thing the project can do. Right now the 2.5D view is a preview
only; the exported font is flat.

Do:

- Build a COLRv1 paint graph per glyph: top face + one layer per wall.
- Use `PaintLinearGradient` (or solid shades) per wall, derived from the existing light
  azimuth/elevation and material preset.
- Add `CPAL` palettes so `font-palette` CSS can switch looks; keep the monochrome `glyf`
  fallback.
- Cap layer count and dedupe shapes to keep file size sane; test in Chromium, Firefox and
  Safari.

Acceptance: the exported color font visibly matches the hero specimen, and the monochrome
fallback still works.

### 2.2 DNA remix links (cheap, high shareability)

- Encode `GridStyleDNA` + overrides in the URL hash (deflate + base64url via `fflate`).
- Deterministic by construction; add a "Remix" button and a small preset gallery.
- No account, no database, no server.

### 2.3 Style interpolation and variable fonts (high effort, high value)

- Map DNA parameters (`stemThickness`, `crossbarHeight`, `cornerRadius`, `cellGap`,
  `outerBevel`) to axes (`wght`, `wdth`, maybe `opsz`).
- Start with multiple static instances (safe); then investigate `fvar`/`STAT`/`gvar`.
- Compatibility is the hard part: outlines must have matching contour/point structure.
  Budget accordingly; don't promise it until a spike proves it.

### 2.4 In-app font QA (medium effort, high trust)

- Integrate Fontspector's WASM build (or run it in CI on exported artifacts).
- Show PASS/WARN/FAIL per check with plain-language explanations.
- Add OTS/Chromium sanitizer and a "load the font in a canvas" smoke test.
- Block only FATAL; educate on WARN.

### 2.5 Palettes, effects and sprite variants (medium)

- COLRv1 palettes and gradient walls.
- SVG sprite with gradients, PNG sprite at multiple sizes, and a CSS snippet.
- Optional outline/shadow variants as separate palettes or layers.

## 3. Architecture and low-level design

### 3.1 Seams, not rewrites

```ts
interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  get(id: string): Promise<FontRecipe | null>;
  save(recipe: FontRecipe): Promise<string>;
  delete(id: string): Promise<void>;
}

interface ArtifactStore {
  put(jobId: string, artifact: LocalArtifact): Promise<void>;
  list(jobId: string): Promise<LocalArtifact[]>;
  url(artifact: LocalArtifact): string;
}

interface CompilerAdapter {
  compile(recipe: FontRecipe, formats: ExportFormat[], signal?: AbortSignal):
    Promise<LocalArtifact[]>;
}
```

Adapters:

- `HttpCompiler` → existing Python API.
- `BrowserOtfCompiler` → `opentype.js` CFF OTF (plain outlines).
- `RustWasmCompiler` → future `write-fonts` build.
- `PyodideCompiler` → optional spike, not the default.

The UI talks to `Exporter`, never to a compiler or a storage backend directly.

### 3.2 Data flow

```
UI inputs (Zustand)
  → ProjectStore (IndexedDB, debounced)
  → grid worker (pure engines)
  → preview (Canvas 2D / optional WebGPU)
Export:
  snapshot FontRecipe → CompilerAdapter → artifacts
  → ArtifactStore (OPFS/IndexedDB) → download/ZIP
```

### 3.3 Storage tiering

| Data | Store | Why |
|---|---|---|
| Recipes, settings, project metadata | IndexedDB (`idb`, ~1 KB) | Structured, indexed, universal |
| Font/PNG/ZIP artifacts (>1 MB) | OPFS | Fast binary I/O, worker-friendly |
| Fallback artifacts | IndexedDB Blobs | Works where OPFS is restricted |
| Preferences/theme | `localStorage` | Tiny, synchronous is fine |

Always call `navigator.storage.persist()` and surface `estimate()` in a diagnostics panel.
Don't adopt SQLite WASM until you actually need joins/aggregates; the data model is small.

### 3.4 Workers and cancellation

- Keep the existing grid worker; add an export worker.
- Protocol: `{ id, type: "compile", recipe, formats }` → progress messages → result.
- Transfer `ArrayBuffer`s, not copies.
- Cancellation: `AbortSignal` for fetch; terminate the worker for WASM/CPU work (WASM cannot
  be interrupted mid-call).
- Consider `OffscreenCanvas` for heavy preview work; avoid blocking the main thread.

### 3.5 Determinism and versioning

- Hash the recipe (stable key order) and record `compilerVersion` in the manifest.
- Keep fixed `head` timestamps, sorted glyph order and sorted keys.
- Golden tests: compile a fixture, assert sha256 per format; update intentionally.
- Keep `audit:random` and add a test that rejects `Date.now()` in engine code.

### 3.6 Validation and errors

- Move Zod schemas to `packages/shared` and use them in the web boundary *and* the compiler
  adapter. Today only the API validates.
- Reject NaN/Infinity/empty subpaths before spawning anything.
- Typed error codes: `E_VALIDATION`, `E_TIMEOUT`, `E_QUOTA`, `E_COMPILER`, `E_STORAGE`.
- User-facing messages, with a "copy diagnostics" action.

### 3.7 Security

- CSP; no `eval`; load WASM from same origin with integrity where possible.
- Sanitize font names and artifact paths (the traversal guard is already fixed).
- If you add ZIP import, guard against zip-slip and decompression bombs.
- COOP/COEP only if you need `SharedArrayBuffer`/threads; otherwise avoid the deployment
  friction.

## 4. Tech stack

### Keep

Bun, Vite, React 19, Zustand, Hono, Drizzle/SQLite, Tailwind, Vitest, Playwright, the pure
engine packages. They are a good fit and the test suite is healthy.

### Add

| Package | Purpose | Notes |
|---|---|---|
| `idb` | IndexedDB wrapper | Tiny; better DX than raw IDB |
| `fflate` | ZIP + deflate | Share links + export bundles |
| `harfbuzzjs` | Real shaping | Type tester / feature inspection |
| `opentype.js` (already a dep) | Browser CFF OTF export, parsing | Writing is CFF1 only |
| `wawoff2` | WOFF2 decode if needed | Only if you parse WOFF2 in-browser |
| `fontspector` WASM | Font QA | CI and/or in-app |

### Evaluate

- **WebGPU / three.js** for a true 3D preview. Viable in 2026, but keep Canvas 2D fallback.
  The current stylized 2.5D look may not need it; use it for shadows, MSAA, real materials.
- **Rust `write-fonts` + `tiny-skia` + WOFF2** via `wasm-pack` for a browser compiler.
  Start with one format and a parity harness; keep Python as the reference.
- **Tauri v2 + PyInstaller sidecar** if desktop/local fidelity is the goal. Lower risk than
  a full WASM compiler, but it is a different product surface.
- **SQLite WASM/OPFS** only if project/history queries grow complicated.

### Avoid (for now)

- Rewriting the compiler in TS by hand (COLRv1/SVG/WOFF2 writers are the hard part).
- Using `fontc` as a library for this recipe format (it expects font sources, TT-only).
- Pyodide as the default path (large download, slow cold start); spike only.
- Making File System Access the only save path (Chromium-only pickers).

## 5. Phased roadmap

### Phase 0 — Baseline (1–2 days)

- Commit the docs and fixes already in the tree.
- Add an API smoke test: create project → export → download artifact → parse header.
- Add a `docs/decisions` entry for the local-first seams.

### Phase 1 — Close the loop (1–2 weeks)

- Export UI wired to the API; artifact list + downloads.
- ZIP bundle with specimen HTML.
- `ProjectStore` (IndexedDB), autosave, project list, import/export.
- Undo/redo for DNA + overrides.
- DOM type tester with the generated font.

Acceptance: refresh-safe work; one-click real font download; running text preview.

### Phase 2 — Make it a font tool (2–4 weeks)

- Metrics panel, auto-spacing, kerning pairs, vertical metrics.
- Lowercase/punctuation/accents; coverage UI.
- Proof sheet; Fontspector in CI.
- Fix the `hmtx`/`OS/2` gaps in `compile.py`.

Acceptance: a paragraph looks intentional; QA report is green (or explained).

### Phase 3 — Differentiate (4–8 weeks)

- 2.5D → COLRv1 layers/gradients + palettes.
- DNA remix links and preset gallery.
- Browser OTF export via `opentype.js`.
- Fontspector WASM in-app.

Acceptance: exported color font matches the studio; share links reproduce the exact style.

### Phase 4 — Scale (8–12+ weeks)

- Variable font spike (axes from DNA; compatibility tests).
- Rust/WASM compiler spike (`write-fonts`), parity harness against Python.
- Optional Tauri desktop build with a Python sidecar.
- Collaboration/cloud sync only if users ask.

## 6. Risks and non-goals

- **Determinism is a feature.** Any new compiler or renderer must preserve seeded RNG, fixed
  timestamps and stable ordering. Add golden tests before changing output.
- **Don't rewrite the compiler before proving browser export demand.** The storage/export
  seams are the work; the compiler language is an implementation detail.
- **COLRv1 file size.** Many wall layers can inflate fonts; dedupe and cap layers.
- **Variable fonts are hard.** Outline compatibility, `gvar`, `STAT` and instance naming are
  a project of their own. Ship static instances first.
- **36 glyphs is a demo.** Say so in the UI until coverage grows.
- **WebGPU/FSA are not universal.** Always ship a fallback and test Safari/Firefox.

## Sources

- Fontra (browser font editor, JS client + Python server):
  https://github.com/fontra/fontra
- fontc releases and limitations (TT-only, no CFF/OTF):
  https://github.com/googlefonts/fontc/releases
- `write-fonts` (Rust OpenType table writer):
  https://docs.rs/write-fonts
- Fontspector (Rust FontBakery successor, WASM web version):
  https://github.com/fonttools/fontspector · https://fonttools.github.io/fontspector
- `opentype.js` v2 capabilities and writing limits:
  https://github.com/opentypejs/opentype.js · https://github.com/opentypejs/opentype.js/issues/788
- HarfBuzz WASM:
  https://github.com/harfbuzz/harfbuzzjs
- WebGPU availability:
  https://web.dev/blog/webgpu-supported-major-browsers
- COLRv1 overview:
  https://developer.chrome.com/blog/colrv1-fonts
- Local-first storage (IndexedDB/OPFS/SQLite WASM):
  https://web.dev/articles/storage-for-the-web ·
  https://www.smashingmagazine.com/2026/05/architecture-local-first-web-development
- File System Access API support:
  https://openpwa.net/compatibility/file-system-access
- Tauri v2 sidecars:
  https://v2.tauri.app/develop/sidecar
- Variable font tables:
  https://learn.microsoft.com/en-us/typography/opentype/spec/fvar
