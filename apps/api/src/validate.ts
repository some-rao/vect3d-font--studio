import { z } from "zod";

/** Zod schemas mirroring the shared types (Phase 5). Validation errors are 400s. */

const glyphPathCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("M"), x: z.number(), y: z.number() }),
  z.object({ type: z.literal("L"), x: z.number(), y: z.number() }),
  z.object({
    type: z.literal("C"),
    c1x: z.number(),
    c1y: z.number(),
    c2x: z.number(),
    c2y: z.number(),
    x: z.number(),
    y: z.number(),
  }),
  z.object({ type: z.literal("Q"), cx: z.number(), cy: z.number(), x: z.number(), y: z.number() }),
  z.object({ type: z.literal("Z") }),
]);

export const glyphPathSchema = z.object({
  glyph: z.string().min(1),
  upem: z.literal(1000),
  subPaths: z.array(z.object({ commands: z.array(glyphPathCommandSchema) })),
});

export const gridStyleDNASchema = z.object({
  topology: z.enum(["dot", "square", "triangle"]),
  resolution: z.number(),
  cellGap: z.number(),
  cornerRadius: z.number(),
  mergeMode: z.enum(["discrete", "boolean"]),
  stemThickness: z.number(),
  crossbarHeight: z.number(),
  outerBevel: z.number(),
  diagonalSteps: z.number(),
  seeds: z.array(z.string()),
});

export const gridCellSchema = z.object({
  x: z.number(),
  y: z.number(),
  active: z.boolean(),
});

export const exportFormatSchema = z.enum([
  "ot-svg-otf",
  "colrv1-ttf",
  "colrv1-woff2",
  "svg-sprites",
  "png-sprites",
]);

export const materialPresetSchema = z.enum([
  "chrome",
  "liquidMetal",
  "glassPuff",
  "celShaded",
  "halftonePop",
]);

export const two5DSchema = z.object({
  extrusion: z.number(),
  bevelDepth: z.number(),
  perspectiveTaper: z.number(),
});

export const lightingSchema = z.object({
  azimuthDeg: z.number(),
  elevationDeg: z.number(),
});

export const materialsSchema = z.object({
  preset: materialPresetSchema,
  params: z.record(z.string(), z.number()),
});

export const createProjectSchema = z.object({
  name: z.string().min(1),
  mode: z.enum(["grid", "upload"]).default("grid"),
  gridStyle: gridStyleDNASchema.nullable().default(null),
  glyphs: z.record(z.string(), glyphPathSchema).default({}),
  glyphOverrides: z.record(z.string(), z.array(gridCellSchema)).default({}),
  two5D: two5DSchema.default({ extrusion: 80, bevelDepth: 0, perspectiveTaper: 0 }),
  lighting: lightingSchema.default({ azimuthDeg: 135, elevationDeg: 45 }),
  materials: materialsSchema.default({ preset: "chrome", params: {} }),
  exportFormats: z.array(exportFormatSchema).default([]),
});

/** PATCH: every field optional, no defaults — only provided keys are updated. */
export const updateProjectSchema = z.object({
  name: z.string().min(1).optional(),
  mode: z.enum(["grid", "upload"]).optional(),
  gridStyle: gridStyleDNASchema.nullable().optional(),
  glyphs: z.record(z.string(), glyphPathSchema).optional(),
  glyphOverrides: z.record(z.string(), z.array(gridCellSchema)).optional(),
  two5D: two5DSchema.optional(),
  lighting: lightingSchema.optional(),
  materials: materialsSchema.optional(),
  exportFormats: z.array(exportFormatSchema).optional(),
});

export const createExportSchema = z.object({
  formats: z.array(exportFormatSchema).min(1),
});

/** Human-readable one-liner for a Zod safeParse failure. */
export function zodMessage(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
}
