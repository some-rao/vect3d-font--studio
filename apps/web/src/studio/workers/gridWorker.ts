import { propagateGrid } from "./computeGrid";
import type { GridCell, GridStyleDNA } from "@vect3d/shared";

export interface GridComputeRequest {
  type: "compute";
  requestId: number;
  dna: GridStyleDNA;
}

export interface GridComputeResponse {
  type: "result";
  requestId: number;
  dna: GridStyleDNA;
  cells: Record<string, GridCell[]>;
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
  const { dna, requestId } = event.data;
  // Only propagation is expensive; overrides and outlines are applied on the
  // main thread so painting a cell never waits for a worker round-trip.
  scope.postMessage({ type: "result", requestId, dna, cells: propagateGrid(dna) });
});
