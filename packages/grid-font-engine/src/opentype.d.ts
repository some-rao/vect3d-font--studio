// Minimal opentype.js 2.0.0 declarations. Kept in sync with
// packages/geometry-engine/src/opentype.d.ts and apps/web/src/opentype.d.ts
// (same file, duplicated here because each package typechecks in its own
// program; triple-slash references are lint-forbidden).
declare module "opentype.js" {
  export interface OpenTypePathCommand {
    type: string;
    x?: number;
    y?: number;
    x1?: number;
    y1?: number;
    x2?: number;
    y2?: number;
  }

  export interface OpenTypePath {
    commands: OpenTypePathCommand[];
  }

  export interface OpenTypeFont {
    unitsPerEm: number;
    getPath(text: string, x: number, y: number, fontSize: number): OpenTypePath;
    charToGlyphIndex(char: string): number;
    hasChar(char: string): boolean;
  }

  export function parse(buffer: ArrayBuffer, options?: Record<string, unknown>): OpenTypeFont;
}
