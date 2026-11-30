import { describe, expect, test } from "bun:test";
import type { MaterialPresetId } from "@vect3d/shared";
import { materialDefaults, paintWall } from "./materials";

const PRESETS: MaterialPresetId[] = ["chrome", "liquidMetal", "glassPuff", "celShaded", "halftonePop"];

describe("paintWall", () => {
  test("all 5 presets produce distinct base colors at the same light", () => {
    const bases = PRESETS.map((p) => paintWall(p, 0.8).base);
    expect(new Set(bases).size).toBe(5);
  });

  test("is deterministic", () => {
    expect(paintWall("chrome", 0.5)).toEqual(paintWall("chrome", 0.5));
    expect(paintWall("halftonePop", 0.3)).toEqual(paintWall("halftonePop", 0.3));
  });

  test("chrome goes from dark to bright with light", () => {
    const dark = paintWall("chrome", 0).base;
    const bright = paintWall("chrome", 1).base;
    expect(dark).not.toBe(bright);
    expect(dark).toBe("#6b7280");
    expect(bright).toBe("#f8fafc");
  });

  test("celShaded quantizes light into at most 3 bands", () => {
    const outs = [0.1, 0.3, 0.5, 0.7, 0.9, 1.0].map((l) => paintWall("celShaded", l).base);
    expect(new Set(outs).size).toBeLessThanOrEqual(3);
  });

  test("glassPuff is translucent, halftonePop adds dots in shadow", () => {
    expect(paintWall("glassPuff", 0.5).alpha).toBeLessThan(1);
    expect(paintWall("halftonePop", 0).dotDensity).toBeGreaterThan(
      paintWall("halftonePop", 1).dotDensity,
    );
  });
});

describe("materialDefaults", () => {
  test("every preset has numeric params", () => {
    for (const p of PRESETS) {
      const params = materialDefaults(p);
      expect(Object.keys(params).length).toBeGreaterThan(0);
      for (const v of Object.values(params)) expect(typeof v).toBe("number");
    }
  });
});
