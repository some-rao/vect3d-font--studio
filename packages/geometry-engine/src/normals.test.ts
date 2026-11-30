import { describe, expect, test } from "bun:test";
import type { GlyphPath } from "@vect3d/shared";
import { buildGlyph3D } from "./extrude";
import {
  AMBIENT_LIGHT,
  outwardNormalForEdge,
  polygonSignedArea,
  wallLightIntensity,
} from "./normals";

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

describe("polygonSignedArea", () => {
  test("CCW square is positive, CW is negative", () => {
    expect(polygonSignedArea([[0, 0], [100, 0], [100, 100], [0, 100]])).toBeGreaterThan(0);
    expect(polygonSignedArea([[0, 0], [0, 100], [100, 100], [100, 0]])).toBeLessThan(0);
  });
});

describe("outwardNormalForEdge", () => {
  test("bottom edge of a CCW square points down (outward)", () => {
    const n = outwardNormalForEdge([0, 0], [200, 0], true);
    expect(n.x).toBeCloseTo(0, 6);
    expect(n.y).toBeCloseTo(-1, 6);
  });

  test("degenerate edge returns the zero normal, not NaN", () => {
    const n = outwardNormalForEdge([5, 5], [5, 5], true);
    expect(n).toEqual({ x: 0, y: 0 });
    expect(wallLightIntensity(n, 0, 0)).toBe(AMBIENT_LIGHT);
  });
});

describe("wallLightIntensity", () => {
  test("wall facing the light is bright, wall facing away is ambient", () => {
    expect(wallLightIntensity({ x: 1, y: 0 }, 0, 0)).toBeCloseTo(1, 3);
    expect(wallLightIntensity({ x: -1, y: 0 }, 0, 0)).toBeCloseTo(AMBIENT_LIGHT, 3);
    expect(wallLightIntensity({ x: 0, y: 1 }, 90, 0)).toBeCloseTo(1, 3);
  });

  test("overhead light leaves every wall at ambient", () => {
    expect(wallLightIntensity({ x: 1, y: 0 }, 0, 90)).toBeCloseTo(AMBIENT_LIGHT, 3);
  });

  test("stays in [ambient, 1] for any input", () => {
    for (const az of [0, 45, 135, 270]) {
      const v = wallLightIntensity({ x: 0.6, y: -0.8 }, az, 30);
      expect(v).toBeGreaterThanOrEqual(AMBIENT_LIGHT);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe("buildGlyph3D normals", () => {
  test("square wall normals point outward, away from the centroid", () => {
    const g3d = buildGlyph3D(square, { depth: 100, bevelDepth: 0, taper: 0 }, 0, 45);
    const centroid: [number, number] = [100, 50];
    for (let w = 0; w < 4; w++) {
      const n = g3d.normals[w * 4];
      const wall = g3d.walls[w];
      const mid: [number, number] = [
        (wall.poly[0][0] + wall.poly[1][0]) / 2,
        (wall.poly[0][1] + wall.poly[1][1]) / 2,
      ];
      const away: [number, number] = [mid[0] - centroid[0], mid[1] - centroid[1]];
      expect(n.x * away[0] + n.y * away[1]).toBeGreaterThan(0);
    }
  });

  test("hole wall normals point into the hole, toward its center", () => {
    const g3d = buildGlyph3D(oGlyph, { depth: 50, bevelDepth: 0, taper: 0 }, 0, 45);
    expect(g3d.walls.length).toBe(8);
    const holeCenter: [number, number] = [500, 500];
    for (let w = 4; w < 8; w++) {
      const n = g3d.normals[w * 4];
      const wall = g3d.walls[w];
      const mid: [number, number] = [
        (wall.poly[0][0] + wall.poly[1][0]) / 2,
        (wall.poly[0][1] + wall.poly[1][1]) / 2,
      ];
      const toward: [number, number] = [holeCenter[0] - mid[0], holeCenter[1] - mid[1]];
      expect(n.x * toward[0] + n.y * toward[1]).toBeGreaterThan(0);
    }
  });
});
