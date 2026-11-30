import { Bezier } from "bezier-js";
import { describe, expect, test } from "bun:test";
import type { GlyphPath } from "@vect3d/shared";
import { buildGlyph3D, extrudeWalls, silhouetteSplitPoints, topFacePolys } from "./extrude";
import { polygonSignedArea } from "./normals";

const square: GlyphPath = {
  glyph: "S",
  upem: 1000,
  subPaths: [
    {
      commands: [
        { type: "M", x: 0, y: 0 },
        { type: "L", x: 200, y: 0 },
        { type: "L", x: 200, y: 100 },
        { type: "L", x: 0, y: 100 },
        { type: "Z" },
      ],
    },
  ],
};

// Outer CCW, inner CW (correct hole winding in y-up coords).
const oGlyph: GlyphPath = {
  glyph: "O",
  upem: 1000,
  subPaths: [
    {
      commands: [
        { type: "M", x: 0, y: 0 },
        { type: "L", x: 1000, y: 0 },
        { type: "L", x: 1000, y: 1000 },
        { type: "L", x: 0, y: 1000 },
        { type: "Z" },
      ],
    },
    {
      commands: [
        { type: "M", x: 300, y: 300 },
        { type: "L", x: 300, y: 700 },
        { type: "L", x: 700, y: 700 },
        { type: "L", x: 700, y: 300 },
        { type: "Z" },
      ],
    },
  ],
};

function polyArea(poly: number[][]): number {
  return Math.abs(polygonSignedArea(poly));
}

const K = 0.5522847498;
const circle: GlyphPath = {
  glyph: "O",
  upem: 1000,
  subPaths: [
    {
      commands: [
        { type: "M", x: 900, y: 500 },
        { type: "C", c1x: 900, c1y: 500 + 400 * K, c2x: 500 + 400 * K, c2y: 900, x: 500, y: 900 },
        { type: "C", c1x: 500 - 400 * K, c1y: 900, c2x: 100, c2y: 500 + 400 * K, x: 100, y: 500 },
        { type: "C", c1x: 100, c1y: 500 - 400 * K, c2x: 500 - 400 * K, c2y: 100, x: 500, y: 100 },
        { type: "C", c1x: 500 + 400 * K, c1y: 100, c2x: 900, c2y: 500 - 400 * K, x: 900, y: 500 },
        { type: "Z" },
      ],
    },
  ],
};

describe("extrudeWalls", () => {
  test("a rectangle produces 4 quad walls with finite coordinates", () => {
    const walls = extrudeWalls(square, { depth: 100, bevelDepth: 0, taper: 0 });
    expect(walls.length).toBe(4);
    for (const w of walls) {
      expect(w.poly.length).toBe(4);
      for (const [x, y] of w.poly) {
        expect(Number.isFinite(x)).toBe(true);
        expect(Number.isFinite(y)).toBe(true);
      }
    }
  });

  test("is deterministic", () => {
    const opts = { depth: 100, bevelDepth: 10, taper: 0.2 };
    expect(extrudeWalls(square, opts)).toEqual(extrudeWalls(square, opts));
  });

  test("holes are preserved: O glyph keeps 4 outer + 4 inner walls", () => {
    const walls = extrudeWalls(oGlyph, { depth: 50, bevelDepth: 0, taper: 0 });
    expect(walls.length).toBe(8);
  });

  test("curved outlines are subdivided, not treated as single edges", () => {
    const walls = extrudeWalls(circle, { depth: 50, bevelDepth: 0, taper: 0 });
    expect(walls.length).toBeGreaterThanOrEqual(40);
  });
});

describe("silhouetteSplitPoints", () => {
  test("finds the silhouette point on a quarter-circle for the up-left direction", () => {
    const quarter = new Bezier(900, 500, 900, 500 + 400 * K, 500 + 400 * K, 900, 500, 900);
    const splits = silhouetteSplitPoints(quarter, [-1, 1]);
    expect(splits.length).toBeGreaterThanOrEqual(1);
    expect(splits[0]).toBeGreaterThan(0.3);
    expect(splits[0]).toBeLessThan(0.7);
  });
});

describe("topFacePolys", () => {
  test("bevel shrinks the top face", () => {
    const tops = topFacePolys(square, { depth: 0, bevelDepth: 20, taper: 0 });
    expect(polyArea(tops[0])).toBeLessThan(200 * 100);
  });

  test("taper shrinks the top face", () => {
    const flat = topFacePolys(square, { depth: 100, bevelDepth: 0, taper: 0 });
    const tapered = topFacePolys(square, { depth: 100, bevelDepth: 0, taper: 0.5 });
    expect(polyArea(tapered[0])).toBeLessThan(polyArea(flat[0]));
  });
});

describe("buildGlyph3D", () => {
  test("returns walls + one normal per vertex", () => {
    const g3d = buildGlyph3D(square, { depth: 100, bevelDepth: 0, taper: 0 }, 0, 45);
    expect(g3d.glyph).toBe("S");
    expect(g3d.walls.length).toBe(4);
    expect(g3d.normals.length).toBe(4 * 4);
    expect(g3d.lights).toEqual({ azimuthDeg: 0, elevationDeg: 45 });
  });
});

describe("perf", () => {
  test("extrude 26 glyphs in under 1s", () => {
    const glyphs: GlyphPath[] = [];
    for (let i = 0; i < 26; i++) {
      const s = 100 + (i % 5) * 50;
      glyphs.push({
        glyph: `G${i}`,
        upem: 1000,
        subPaths: [
          {
            commands: [
              { type: "M", x: 0, y: 0 },
              { type: "L", x: s, y: 0 },
              { type: "L", x: s, y: s },
              { type: "L", x: 0, y: s },
              { type: "Z" },
            ],
          },
        ],
      });
    }
    const t0 = performance.now();
    for (const g of glyphs) {
      extrudeWalls(g, { depth: 100, bevelDepth: 10, taper: 0.2 });
    }
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
