import { useEffect, useRef, useState } from "react";
import type { GlyphPath, GridCell, GridStyleDNA } from "@vect3d/shared";
import { computeGrid } from "../workers/computeGrid";
import type { GridComputeResponse } from "../workers/gridWorker";

export interface GridComputationState {
  cells: Record<string, GridCell[]>;
  outlines: Record<string, GlyphPath>;
  computing: boolean;
}

const DEBOUNCE_MS = 200;

const EMPTY: GridComputationState = { cells: {}, outlines: {}, computing: false };

/**
 * Debounced (200ms) A–Z recalculation, offloaded to a Web Worker when one
 * can be constructed, with a main-thread fallback (node/vitest, or Worker
 * construction failure).
 *
 * First-paint choice: the initial state is computed synchronously on the
 * main thread (same cost as the pre-Phase-6 useMemo), so the Studio never
 * mounts empty — the worker only takes over for later updates. A stale
 * worker result (older requestId) is ignored.
 */
export function useGridComputation(
  dna: GridStyleDNA,
  overrides: Record<string, GridCell[]>,
  enabled: boolean,
): GridComputationState {
  const [state, setState] = useState<GridComputationState>(() =>
    enabled ? { ...computeGrid(dna, overrides), computing: false } : EMPTY,
  );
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
        setState({ cells: event.data.cells, outlines: event.data.outlines, computing: false });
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
      setState(EMPTY);
      return;
    }
    setState((s) => ({ ...s, computing: true }));
    const timer = setTimeout(() => {
      const requestId = ++requestIdRef.current;
      const worker = workerRef.current;
      if (worker) {
        worker.postMessage({ type: "compute", requestId, dna, overrides });
      } else {
        // Main-thread fallback (node/vitest, or no Worker available).
        const { cells, outlines } = computeGrid(dna, overrides);
        if (requestId === requestIdRef.current) {
          setState({ cells, outlines, computing: false });
        }
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [dna, overrides, enabled]);

  return state;
}
