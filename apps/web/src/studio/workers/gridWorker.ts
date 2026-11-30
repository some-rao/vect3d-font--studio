import { computeGrid } from "./computeGrid";
import type { GlyphPath, GridCell, GridStyleDNA } from "@vect3d/shared";

export interface GridComputeRequest {
  type: "compute";
  dna: GridStyleDNA;
  overrides: Record<string, GridCell[]>;
}

export interface GridComputeResponse {
  type: "result";
  requestId: number;
  cells: Record<string, GridCell[]>;
  outlines: Record<string, GlyphPath>;
}

// Thin wrapper: the heavy work lives in computeGrid (pure, unit-tested).
// `self` is cast instead of referencing the webworker lib so this file
// typechecks in the web program without extra lib config.
const scope = self as unknown as {
  addEventListener: (
    type: string,
    listener: (event: MessageEvent<GridComputeRequest>) => void,
  ) => void;
  postMessage: (message: GridComputeResponse) => void;
};

scope.addEventListener("message", (event) => {
  const { dna, overrides, requestId } = event.data as GridComputeRequest & { requestId: number };
  const { cells, outlines } = computeGrid(dna, overrides);
  scope.postMessage({ type: "result", requestId, cells, outlines });
});
