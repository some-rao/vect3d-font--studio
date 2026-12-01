import { beforeEach, describe, expect, test } from "vitest";
import { propagate } from "@vect3d/grid-font-engine";
import { DEFAULT_DNA, DEFAULT_VIEW, useStudioStore } from "../src/studio/store/useStudioStore";

beforeEach(() => {
  useStudioStore.getState().reset();
});

describe("useStudioStore", () => {
  test("initial state matches the defaults", () => {
    const s = useStudioStore.getState();
    expect(s.mode).toBe("grid");
    expect(s.dna).toEqual(DEFAULT_DNA);
    expect(s.view).toEqual(DEFAULT_VIEW);
    expect(s.material).toBe("chrome");
    expect(s.selectedGlyph).toBe("A");
    expect(s.overrides).toEqual({});
    expect(s.uploaded).toEqual([]);
    expect(s.uploadError).toBeNull();
  });

  test("setDNA merges a patch into the DNA", () => {
    useStudioStore.getState().setDNA({ resolution: 32, topology: "dot" });
    const s = useStudioStore.getState();
    expect(s.dna.resolution).toBe(32);
    expect(s.dna.topology).toBe("dot");
    expect(s.dna.cellGap).toBe(DEFAULT_DNA.cellGap);
  });

  test("setDNA drops painted overrides when the resolution changes", () => {
    useStudioStore.getState().setOverride("A", [{ x: 1, y: 1, active: true }]);
    useStudioStore.getState().setDNA({ resolution: 24 });
    expect(useStudioStore.getState().overrides).toEqual({});
  });

  test("setDNA keeps painted overrides for non-resolution changes", () => {
    useStudioStore.getState().setOverride("A", [{ x: 1, y: 1, active: true }]);
    useStudioStore.getState().setDNA({ topology: "dot" });
    expect(useStudioStore.getState().overrides["A"]).toHaveLength(1);
  });

  test("setView merges a patch into the view", () => {
    useStudioStore.getState().setView({ extrusion: 150, azimuth: 90 });
    const s = useStudioStore.getState();
    expect(s.view.extrusion).toBe(150);
    expect(s.view.azimuth).toBe(90);
    expect(s.view.elevation).toBe(DEFAULT_VIEW.elevation);
  });

  test("setMode switches between grid and upload", () => {
    useStudioStore.getState().setMode("upload");
    expect(useStudioStore.getState().mode).toBe("upload");
    useStudioStore.getState().setMode("grid");
    expect(useStudioStore.getState().mode).toBe("grid");
  });

  test("setOverride / clearOverride round-trip", () => {
    const cells = [
      { x: 1, y: 1, active: true },
      { x: 2, y: 2, active: true },
    ];
    useStudioStore.getState().setOverride("A", cells);
    expect(useStudioStore.getState().overrides["A"]).toEqual(cells);
    useStudioStore.getState().clearOverride("A");
    expect(useStudioStore.getState().overrides["A"]).toBeUndefined();
  });

  test("setUploaded selects the first glyph and clears errors", () => {
    useStudioStore.getState().setUploadError("boom");
    useStudioStore.getState().setUploaded([
      { glyph: "B", upem: 1000, subPaths: [] },
      { glyph: "C", upem: 1000, subPaths: [] },
    ]);
    const s = useStudioStore.getState();
    expect(s.selectedGlyph).toBe("B");
    expect(s.uploaded).toHaveLength(2);
    expect(s.uploadError).toBeNull();
  });

  test("setUploaded with no glyphs falls back to A", () => {
    useStudioStore.getState().selectGlyph("Z");
    useStudioStore.getState().setUploaded([]);
    expect(useStudioStore.getState().selectedGlyph).toBe("A");
  });

  test("reset restores the defaults", () => {
    const api = useStudioStore.getState();
    api.setDNA({ resolution: 32 });
    api.setView({ extrusion: 200 });
    api.setMode("upload");
    api.setMaterial("halftonePop");
    api.selectGlyph("Z");
    api.setOverride("Z", [{ x: 0, y: 0, active: true }]);
    api.reset();
    const s = useStudioStore.getState();
    expect(s.mode).toBe("grid");
    expect(s.dna).toEqual(DEFAULT_DNA);
    expect(s.view).toEqual(DEFAULT_VIEW);
    expect(s.material).toBe("chrome");
    expect(s.selectedGlyph).toBe("A");
    expect(s.overrides).toEqual({});
    expect(s.uploaded).toEqual([]);
  });

  test("determinism: propagate of the same DNA is deep-equal and covers 36 glyphs", () => {
    const a = propagate(DEFAULT_DNA);
    const b = propagate(DEFAULT_DNA);
    expect(a).toEqual(b);
    expect(Object.keys(a)).toHaveLength(36);
    for (const glyph of Object.keys(a)) {
      expect(a[glyph].length).toBeGreaterThan(0);
    }
  });
});
