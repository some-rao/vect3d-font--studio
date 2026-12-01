import { useEffect, useMemo, useRef, useState } from "react";
import type { GlyphPath, GridCell, GridStyleDNA } from "@vect3d/shared";
import { dnaFingerprint } from "@vect3d/grid-font-engine";
import { computeGridFromCells, propagateGrid } from "../workers/computeGrid";
import type { GridComputeResponse } from "../workers/gridWorker";

export interface GridComputationState {
  cells: Record<string, GridCell[]>;
  outlines: Record<string, GlyphPath>;
  /** The DNA the cells were propagated with (lags the store while computing). */
  dna: GridStyleDNA;
  computing: boolean;
}

/**
 * DNA propagation is debounced and offloaded to a Web Worker; painted
 * overrides are applied immediately on the main thread.
 *
 * The split matters for interactivity: propagation of all 36 glyphs costs
 * ~90ms, while re-outlining a single painted glyph costs <1ms. Treating every
 * cell edit as a full recompute made the grid builder feel frozen, so the two
 * paths are kept separate:
 *
 *   DNA change   -> debounce -> worker propagate -> base cells
 *   paint stroke -> base cells + overrides -> outline (main thread, instant)
 *
 * First paint is computed synchronously (same cost as the pre-worker
 * useMemo) so the Studio never mounts empty. A stale worker result (older
 * requestId) is ignored.
 */
export function useGridComputation(
  dna: GridStyleDNA,
  overrides: Record<string, GridCell[]>,
  enabled: boolean,
): GridComputationState {
  const [base, setBase] = useState<{ dna: GridStyleDNA; cells: Record<string, GridCell[]> } | null>(
    () => (enabled ? { dna, cells: propagateGrid(dna) } : null),
  );
  const [computing, setComputing] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);

  // Create the worker once. Failure (no Worker global, bundler, CSP) falls
  // back to main-thread compute — never throws.
  useEffect(() => {
    try {
      const worker = new Worker(new URL("../workers/gridWorker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = (event: MessageEvent<GridComputeResponse>) => {
        if (event.data.type !== "result") return;
        if (event.data.requestId !== requestIdRef.current) return; // stale
        setBase({ dna: event.data.dna, cells: event.data.cells });
        setComputing(false);
      };
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setComputing(false);
      return;
    }
    // Already current: initial mount, or re-enabled with an unchanged DNA.
    if (base && dnaFingerprint(base.dna) === dnaFingerprint(dna)) return;
    if (!base) {
      setBase({ dna, cells: propagateGrid(dna) });
      return;
    }
    setComputing(true);
    const timer = setTimeout(() => {
      const requestId = ++requestIdRef.current;
      const worker = workerRef.current;
      if (worker) {
        worker.postMessage({ type: "compute", requestId, dna });
      } else {
        // Main-thread fallback (node/vitest, or no Worker available).
        const cells = propagateGrid(dna);
        if (requestId === requestIdRef.current) {
          setBase({ dna, cells });
          setComputing(false);
        }
      }
    }, 120);
    return () => clearTimeout(timer);
    // `base` is deliberately omitted: it changes when a result arrives, and
    // re-running the effect then would re-post the same DNA.
  }, [dna, enabled]);

  const computation = useMemo(() => {
    if (!base || !enabled) return { cells: {}, outlines: {} };
    return computeGridFromCells(base.dna, base.cells, overrides);
  }, [base, overrides, enabled]);

  return {
    cells: computation.cells,
    outlines: computation.outlines,
    dna: base?.dna ?? dna,
    computing,
  };
}
