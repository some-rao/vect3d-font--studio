import { describe, expect, test } from "bun:test";
import { CANONICAL_SKELETONS, skeletonFor } from "./skeletons";

const EXPECTED_GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

describe("CANONICAL_SKELETONS", () => {
  test("has exactly 36 glyphs: A-Z + 0-9", () => {
    expect(CANONICAL_SKELETONS).toHaveLength(36);
    const glyphs = CANONICAL_SKELETONS.map((s) => s.glyph).sort();
    expect(glyphs).toEqual([...EXPECTED_GLYPHS].sort());
  });

  test("glyph names are unique", () => {
    const glyphs = CANONICAL_SKELETONS.map((s) => s.glyph);
    expect(new Set(glyphs).size).toBe(36);
  });

  test("every glyph has at least one part", () => {
    for (const s of CANONICAL_SKELETONS) {
      expect(s.parts.length).toBeGreaterThan(0);
    }
  });

  test("every part is finite and inside the 1000 box", () => {
    for (const s of CANONICAL_SKELETONS) {
      for (const part of s.parts) {
        for (const value of Object.values(part)) {
          if (typeof value === "number") {
            expect(Number.isFinite(value)).toBe(true);
          }
        }
        switch (part.type) {
          case "stem":
          case "crossbar":
            expect(part.x).toBeGreaterThanOrEqual(0);
            expect(part.y).toBeGreaterThanOrEqual(0);
            expect(part.x + part.w).toBeLessThanOrEqual(1000);
            expect(part.y + part.h).toBeLessThanOrEqual(1000);
            expect(part.w).toBeGreaterThan(0);
            expect(part.h).toBeGreaterThan(0);
            break;
          case "oval":
          case "hole":
            expect(part.cx - part.rx).toBeGreaterThanOrEqual(0);
            expect(part.cy - part.ry).toBeGreaterThanOrEqual(0);
            expect(part.cx + part.rx).toBeLessThanOrEqual(1000);
            expect(part.cy + part.ry).toBeLessThanOrEqual(1000);
            break;
          case "arch": {
            // An arch only spans its arc, so sample the arc (not the full circle).
            const startDeg = part.startDeg ?? -90;
            const endDeg = part.endDeg ?? 90;
            const span = ((endDeg - startDeg) % 360 + 360) % 360 || 360;
            for (let i = 0; i <= 8; i++) {
              const a = ((startDeg + (span * i) / 8) * Math.PI) / 180;
              for (const r of [part.r, part.r - part.w]) {
                const px = part.cx + r * Math.cos(a);
                const py = part.cy + r * Math.sin(a);
                expect(px).toBeGreaterThanOrEqual(0);
                expect(px).toBeLessThanOrEqual(1000);
                expect(py).toBeGreaterThanOrEqual(0);
                expect(py).toBeLessThanOrEqual(1000);
              }
            }
            expect(part.r).toBeGreaterThan(part.w);
            break;
          }
          case "diagonal":
            expect(part.x1).toBeGreaterThanOrEqual(0);
            expect(part.x1).toBeLessThanOrEqual(1000);
            expect(part.y1).toBeGreaterThanOrEqual(0);
            expect(part.y1).toBeLessThanOrEqual(1000);
            expect(part.x2).toBeGreaterThanOrEqual(0);
            expect(part.x2).toBeLessThanOrEqual(1000);
            expect(part.y2).toBeGreaterThanOrEqual(0);
            expect(part.y2).toBeLessThanOrEqual(1000);
            expect(part.w).toBeGreaterThan(0);
            break;
        }
      }
    }
  });

  test("skeletonFor finds H and returns undefined for unknown glyphs", () => {
    expect(skeletonFor("H")?.glyph).toBe("H");
    expect(skeletonFor("0")?.glyph).toBe("0");
    expect(skeletonFor("?")).toBeUndefined();
  });
});
