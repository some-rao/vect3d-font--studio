import { describe, expect, test } from "bun:test";
import type { GlyphPath } from "@vect3d/shared";
import {
  differencePolys,
  flattenPaths,
  inflatePolys,
  intersectPolys,
  polyArea,
  unionPolys,
  unionWithSnap,
} from "./merge";

const sq = (x: number, y: number, s: number): number[][] => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
];

describe("unionPolys", () => {
  test("two overlapping squares union to one polygon with the right area", () => {
    const u = unionPolys([sq(0, 0, 100), sq(50, 50, 100)]);
    expect(u.length).toBe(1);
    expect(polyArea(u[0])).toBeCloseTo(100 * 100 + 100 * 100 - 50 * 50, 0);
  });

  test("two separate squares stay separate", () => {
    expect(unionPolys([sq(0, 0, 100), sq(200, 0, 100)]).length).toBe(2);
  });

  test("is deterministic", () => {
    const a = [sq(0, 0, 100), sq(50, 50, 100)];
    expect(unionPolys(a)).toEqual(unionPolys(a));
  });
});

describe("intersectPolys / differencePolys", () => {
  test("intersection of two overlapping squares is the overlap", () => {
    const i = intersectPolys([sq(0, 0, 100)], [sq(50, 50, 100)]);
    expect(i.length).toBe(1);
    expect(polyArea(i[0])).toBeCloseTo(50 * 50, 0);
  });

  test("difference removes the overlap", () => {
    const d = differencePolys([sq(0, 0, 100)], [sq(50, 0, 100)]);
    expect(d.length).toBe(1);
    expect(polyArea(d[0])).toBeCloseTo(50 * 100, 0);
  });
});

describe("inflatePolys", () => {
  test("positive delta grows, negative delta shrinks", () => {
    const grown = inflatePolys([sq(0, 0, 100)], 10);
    expect(polyArea(grown[0])).toBeGreaterThan(100 * 100);
    expect(polyArea(grown[0])).toBeLessThan(120 * 120);
    const shrunk = inflatePolys([sq(0, 0, 100)], -10);
    expect(polyArea(shrunk[0])).toBeGreaterThan(5000);
    expect(polyArea(shrunk[0])).toBeLessThan(100 * 100);
  });
});

describe("unionWithSnap", () => {
  test("squares 4 apart merge, 7 apart stay separate (SNAP_TOL = 5)", () => {
    expect(unionWithSnap([sq(0, 0, 100), sq(104, 0, 100)]).length).toBe(1);
    expect(unionWithSnap([sq(0, 0, 100), sq(107, 0, 100)]).length).toBe(2);
  });
});

describe("flattenPaths", () => {
  test("O glyph keeps its hole as a second subPath", () => {
    const o: GlyphPath = {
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
    const flat = flattenPaths(o);
    expect(flat.subPaths.length).toBe(2);
  });
});
