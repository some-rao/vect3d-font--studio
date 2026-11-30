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
