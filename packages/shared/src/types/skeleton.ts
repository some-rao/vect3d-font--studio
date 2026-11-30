export type SkeletonPart =
  | { type: "stem"; x: number; y: number; w: number; h: number } // rectangle
  | { type: "oval"; cx: number; cy: number; rx: number; ry: number } // capsule/ellipse
  | { type: "crossbar"; x: number; y: number; w: number; h: number } // H crossbar
  | {
      type: "arch";
      cx: number;
      cy: number;
      r: number;
      w: number;
      /** Arc span in degrees, CCW from +x. Default -90..90 (right half, the bowl). */
      startDeg?: number;
      endDeg?: number;
    } // bowl arc (annulus sector)
  | { type: "hole"; cx: number; cy: number; rx: number; ry: number } // inner hole
  | { type: "diagonal"; x1: number; y1: number; x2: number; y2: number; w: number }; // thick line segment

export interface CanonicalSkeleton {
  glyph: string;
  parts: SkeletonPart[];
}
