export interface GlyphPath {
  glyph: string;
  upem: 1000;
  /** Outline contours in y-up, baseline = 0, x in [0,1000] */
  subPaths: GlyphSubPath[];
}

export interface GlyphSubPath {
  commands: GlyphPathCommand[];
}

export type GlyphPathCommand =
  | { type: "M"; x: number; y: number }
  | { type: "L"; x: number; y: number }
  | { type: "C"; c1x: number; c1y: number; c2x: number; c2y: number; x: number; y: number }
  | { type: "Q"; cx: number; cy: number; x: number; y: number }
  | { type: "Z" };
