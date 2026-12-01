import { create } from "zustand";
import type { GlyphPath, GridCell, GridStyleDNA, MaterialPresetId } from "@vect3d/shared";

export type StudioMode = "grid" | "upload";

export const DEFAULT_DNA: GridStyleDNA = {
  topology: "square",
  resolution: 20,
  cellGap: 0,
  cornerRadius: 0,
  mergeMode: "boolean",
  stemThickness: 2.4,
  crossbarHeight: 2,
  outerBevel: 0,
  diagonalSteps: 0,
  seeds: ["H", "O"],
};

export interface StudioView {
  extrusion: number;
  bevel: number;
  taper: number;
  azimuth: number;
  elevation: number;
}

export const DEFAULT_VIEW: StudioView = {
  extrusion: 80,
  bevel: 0,
  taper: 0,
  azimuth: 135,
  elevation: 45,
};

export interface StudioState {
  mode: StudioMode;
  dna: GridStyleDNA;
  view: StudioView;
  material: MaterialPresetId;
  selectedGlyph: string;
  overrides: Record<string, GridCell[]>;
  uploaded: GlyphPath[];
  uploadError: string | null;
  setMode: (mode: StudioMode) => void;
  setDNA: (patch: Partial<GridStyleDNA>) => void;
  setView: (patch: Partial<StudioView>) => void;
  setMaterial: (material: MaterialPresetId) => void;
  selectGlyph: (glyph: string) => void;
  setOverride: (glyph: string, cells: GridCell[]) => void;
  clearOverride: (glyph: string) => void;
  setUploaded: (glyphs: GlyphPath[]) => void;
  setUploadError: (message: string | null) => void;
  reset: () => void;
}

const initialState = {
  mode: "grid" as StudioMode,
  dna: DEFAULT_DNA,
  view: DEFAULT_VIEW,
  material: "chrome" as MaterialPresetId,
  selectedGlyph: "A",
  overrides: {} as Record<string, GridCell[]>,
  uploaded: [] as GlyphPath[],
  uploadError: null as string | null,
};

/**
 * The Studio's single source of truth. Holds only inputs — propagated cells
 * and outlines are derived in components (useMemo), so the store stays
 * serializable and every render is a pure function of this state.
 */
export const useStudioStore = create<StudioState>()((set) => ({
  ...initialState,
  setMode: (mode) => set({ mode }),
  setDNA: (patch) =>
    set((s) => {
      const dna = { ...s.dna, ...patch };
      // Cell coordinates are lattice indices, so a resolution change makes
      // every painted override invalid. Drop them instead of rendering
      // out-of-bounds cells.
      const resolutionChanged =
        patch.resolution !== undefined && patch.resolution !== s.dna.resolution;
      return resolutionChanged ? { dna, overrides: {} } : { dna };
    }),
  setView: (patch) => set((s) => ({ view: { ...s.view, ...patch } })),
  setMaterial: (material) => set({ material }),
  selectGlyph: (glyph) => set({ selectedGlyph: glyph }),
  setOverride: (glyph, cells) =>
    set((s) => ({ overrides: { ...s.overrides, [glyph]: cells } })),
  clearOverride: (glyph) =>
    set((s) => {
      const overrides = { ...s.overrides };
      delete overrides[glyph];
      return { overrides };
    }),
  setUploaded: (glyphs) =>
    set({
      uploaded: glyphs,
      uploadError: null,
      selectedGlyph: glyphs[0]?.glyph ?? "A",
    }),
  setUploadError: (uploadError) => set({ uploadError }),
  reset: () =>
    set({
      ...initialState,
      dna: { ...DEFAULT_DNA },
      view: { ...DEFAULT_VIEW },
      overrides: {},
      uploaded: [],
    }),
}));
