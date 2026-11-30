import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Drizzle schema (Phase 5). Mirrors the shared types in packages/shared;
 * JSON fields are stored as TEXT and parsed at the route boundary.
 */
export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  mode: text("mode").notNull(), // "grid" | "upload"
  gridStyle: text("grid_style"), // GridStyleDNA JSON, null in upload mode
  glyphs: text("glyphs").notNull(), // Record<string, GlyphPath> JSON
  glyphOverrides: text("glyph_overrides").notNull(), // Record<string, GridCell[]> JSON
  two5D: text("two5d").notNull(), // {extrusion, bevelDepth, perspectiveTaper} JSON
  lighting: text("lighting").notNull(), // {azimuthDeg, elevationDeg} JSON
  materials: text("materials").notNull(), // {preset, params} JSON
  exportFormats: text("export_formats").notNull(), // ExportFormat[] JSON
  createdAt: integer("created_at").notNull(), // ms epoch
  updatedAt: integer("updated_at").notNull(), // ms epoch
});

export const exportJobs = sqliteTable("exports", {
  id: text("id").primaryKey(),
  recipeId: text("recipe_id")
    .notNull()
    .references(() => projects.id),
  formats: text("formats").notNull(), // ExportFormat[] JSON
  status: text("status").notNull(), // "queued" | "running" | "succeeded" | "failed"
  artifacts: text("artifacts"), // [{format, file, sizeBytes, sha256}] JSON
  error: text("error"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const uploads = sqliteTable("uploads", {
  id: text("id").primaryKey(),
  fileName: text("file_name").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  glyphCount: integer("glyph_count").notNull(),
  glyphs: text("glyphs").notNull(), // GlyphPath[] JSON
  createdAt: integer("created_at").notNull(),
});
