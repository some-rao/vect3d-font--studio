import type { GlyphPath } from "./glyph";
import type { GridCell, GridStyleDNA } from "./grid";

export type MaterialPresetId =
  | "chrome"
  | "liquidMetal"
  | "glassPuff"
  | "celShaded"
  | "halftonePop";

export interface MaterialParams {
  /** Free-form numeric parameters, interpreted per preset (e.g. roughness, puff). */
  [key: string]: number;
}

export interface FontRecipe {
  id: string;
  name: string;
  mode: "grid" | "upload"; // stretch: add "hybrid" later
  gridStyle: GridStyleDNA | null; // grid mode only
  glyphs: Record<string, GlyphPath>; // normalized A–Z + 0–9 (+ uploaded glyphs in upload mode)
  glyphOverrides: Record<string, GridCell[]>; // grid mode: manual overrides per glyph
  two5D: {
    extrusion: number; // wall depth (UPEM)
    bevelDepth: number; // inward bevel amount
    perspectiveTaper: number; // 0..1: top-face width shrink per depth step
  };
  lighting: { azimuthDeg: number; elevationDeg: number };
  materials: { preset: MaterialPresetId; params: MaterialParams };
  exportFormats: ExportFormat[];
  createdAt: number;
  updatedAt: number;
}

export type ExportFormat = "ot-svg-otf" | "colrv1-ttf" | "colrv1-woff2" | "svg-sprites" | "png-sprites";
export type ExportJobStatus = "queued" | "running" | "succeeded" | "failed";

export interface ExportJob {
  id: string;
  recipeId: string;
  formats: ExportFormat[];
  status: ExportJobStatus;
  artifacts?: Array<{ format: ExportFormat; url: string; sizeBytes?: number }>;
  error?: string;
}

export interface GlyphWall {
  poly: number[][];
} // wall polygon in 1000 box

export interface Glyph3D {
  glyph: string;
  outline: GlyphPath;
  walls: GlyphWall[];
  normals: Array<{ x: number; y: number }>; // per wall poly vertex
  lights: { azimuthDeg: number; elevationDeg: number };
}
