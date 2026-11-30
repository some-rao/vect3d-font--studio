import { describe, expect, test } from "bun:test";
import { extractDNA } from "./dna";
import type { GlyphPath, GlyphSubPath } from "@vect3d/shared";

function rect(x0: number, y0: number, x1: number, y1: number): GlyphSubPath {
  return {
    commands: [
      { type: "M", x: x0, y: y0 },
      { type: "L", x: x1, y: y0 },
      { type: "L", x: x1, y: y1 },
      { type: "L", x: x0, y: y1 },
      { type: "Z" },
    ],
  };
}

/** Multi-contour H: two stems + crossbar as separate contours. */
const H_MULTI: GlyphPath = {
  glyph: "H",
  upem: 1000,
  subPaths: [rect(100, 0, 220, 700), rect(580, 0, 700, 700), rect(100, 300, 700, 400)],
};

/** Single-contour H: a real font outline (12 points, one contour). */
const H_SINGLE: GlyphPath = {
  glyph: "H",
  upem: 1000,
  subPaths: [
    {
      commands: [
        { type: "M", x: 100, y: 0 },
        { type: "L", x: 100, y: 700 },
        { type: "L", x: 220, y: 700 },
        { type: "L", x: 220, y: 400 },
        { type: "L", x: 580, y: 400 },
        { type: "L", x: 580, y: 700 },
        { type: "L", x: 700, y: 700 },
        { type: "L", x: 700, y: 0 },
        { type: "L", x: 580, y: 0 },
        { type: "L", x: 580, y: 300 },
        { type: "L", x: 220, y: 300 },
        { type: "L", x: 220, y: 0 },
        { type: "Z" },
      ],
    },
  ],
};

/** O: outer rect + inner hole rect. */
const O_SEED: GlyphPath = {
  glyph: "O",
  upem: 1000,
  subPaths: [rect(100, 100, 900, 900), rect(300, 300, 700, 700)],
};

describe("extractDNA", () => {
  test("multi-contour H + O: stem 2.4 cells, crossbar 2 cells, boolean, resolution 20", () => {
    const dna = extractDNA([H_MULTI, O_SEED]);
    expect(dna.topology).toBe("square");
    expect(dna.resolution).toBe(20);
    expect(dna.stemThickness).toBeCloseTo(2.4, 6);
    expect(dna.crossbarHeight).toBeCloseTo(2, 6);
    expect(dna.mergeMode).toBe("boolean");
    expect(dna.cellGap).toBe(0);
    expect(dna.cornerRadius).toBe(0);
    expect(dna.outerBevel).toBe(0);
    expect(dna.diagonalSteps).toBe(0);
    expect(dna.seeds).toEqual(["H", "O"]);
  });

  test("single-contour H + O gives the same DNA (edge fallback)", () => {
    const dna = extractDNA([H_SINGLE, O_SEED]);
    expect(dna.resolution).toBe(20);
    expect(dna.stemThickness).toBeCloseTo(2.4, 6);
    expect(dna.crossbarHeight).toBeCloseTo(2, 6);
    expect(dna.mergeMode).toBe("boolean");
    expect(dna.cellGap).toBe(0);
  });

  test("deterministic: extracting twice gives the same DNA", () => {
    expect(extractDNA([H_MULTI, O_SEED])).toEqual(extractDNA([H_MULTI, O_SEED]));
  });

  test("missing H throws", () => {
    expect(() => extractDNA([O_SEED])).toThrow(/missing H/);
  });

  test("missing O throws", () => {
    expect(() => extractDNA([H_MULTI])).toThrow(/missing O/);
  });

  test("rounded caps set cornerRadius", () => {
    const roundedH: GlyphPath = {
      glyph: "H",
      upem: 1000,
      subPaths: [
        {
          commands: [
            { type: "M", x: 100, y: 0 },
            { type: "L", x: 220, y: 0 },
            { type: "L", x: 220, y: 650 },
            { type: "Q", cx: 220, cy: 700, x: 170, y: 700 },
            { type: "L", x: 100, y: 700 },
            { type: "Z" },
          ],
        },
        rect(580, 0, 700, 700),
        rect(100, 300, 700, 400),
      ],
    };
    const dna = extractDNA([roundedH, O_SEED]);
    expect(dna.cornerRadius).toBe(1);
  });
});
