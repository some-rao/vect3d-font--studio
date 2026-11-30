export type GridTopology = "dot" | "square" | "triangle";
export type MergeMode = "discrete" | "boolean";

export interface GridStyleDNA {
  topology: GridTopology;
  resolution: number; // cells/axis (square, triangle); dots-per-em (dot)
  cellGap: number; // spacing in grid units
  cornerRadius: number; // 0..1 fraction of cell width; 0 = square
  mergeMode: MergeMode;
  stemThickness: number; // vertical stroke width, cells (from H seed)
  crossbarHeight: number; // H crossbar thickness, cells (from H seed)
  outerBevel: number; // outer-corner bevel, cells (from O seed)
  diagonalSteps: number; // diagonal primitive step size, cells
  seeds: string[]; // seed glyph names used, e.g. ["H","O"]
}

export interface GridCell {
  x: number;
  y: number;
  active: boolean;
}
