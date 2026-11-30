import type { ExportFormat, ExportJobStatus, FontRecipe, GlyphPath } from "@vect3d/shared";
import type { exportJobs, projects, uploads } from "../db/schema";

/** Row parsing: JSON TEXT columns become objects again at the route boundary. */

export function parseProject(row: typeof projects.$inferSelect): FontRecipe {
  return {
    id: row.id,
    name: row.name,
    mode: row.mode as FontRecipe["mode"],
    gridStyle: row.gridStyle ? JSON.parse(row.gridStyle) : null,
    glyphs: JSON.parse(row.glyphs) as Record<string, GlyphPath>,
    glyphOverrides: JSON.parse(row.glyphOverrides),
    two5D: JSON.parse(row.two5D),
    lighting: JSON.parse(row.lighting),
    materials: JSON.parse(row.materials),
    exportFormats: JSON.parse(row.exportFormats) as ExportFormat[],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ApiExportArtifact {
  format: ExportFormat;
  file: string;
  sizeBytes: number;
  sha256: string;
}

export interface ApiExportJob {
  id: string;
  recipeId: string;
  formats: ExportFormat[];
  status: ExportJobStatus;
  artifacts?: ApiExportArtifact[];
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export function parseExportJob(row: typeof exportJobs.$inferSelect): ApiExportJob {
  return {
    id: row.id,
    recipeId: row.recipeId,
    formats: JSON.parse(row.formats) as ExportFormat[],
    status: row.status as ExportJobStatus,
    artifacts: row.artifacts ? (JSON.parse(row.artifacts) as ApiExportArtifact[]) : undefined,
    error: row.error ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ApiUpload {
  id: string;
  fileName: string;
  sizeBytes: number;
  glyphCount: number;
  glyphs: GlyphPath[];
  createdAt: number;
}

export function parseUpload(row: typeof uploads.$inferSelect): ApiUpload {
  return {
    id: row.id,
    fileName: row.fileName,
    sizeBytes: row.sizeBytes,
    glyphCount: row.glyphCount,
    glyphs: JSON.parse(row.glyphs) as GlyphPath[],
    createdAt: row.createdAt,
  };
}
