import { describe, expect, test } from "bun:test";
import type { GlyphPath } from "@vect3d/shared";
import {
  closeContours,
  flattenPath,
  fromOpenTypePath,
  normalizeTo1000,
  pathBounds,
  scaleAndCenter,
} from "./normalize";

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

describe("pathBounds", () => {
  test("measures a rectangle", () => {
    const b = pathBounds(square);
    expect(b.width).toBe(200);
    expect(b.height).toBe(100);
    expect(b.minX).toBe(0);
    expect(b.minY).toBe(0);
  });
});

describe("normalizeTo1000", () => {
  test("flips y-down input to y-up, scales the largest dimension to 1000, offsets min to 0", () => {
    // opentype.js getPath output: y-down triangle, apex at y=-800.
    const tri: GlyphPath = {
      glyph: "A",
      upem: 1000,
      subPaths: [
        {
          commands: [
            { type: "M", x: 900, y: 0 },
            { type: "L", x: 100, y: 0 },
            { type: "L", x: 500, y: -800 },
          ],
        },
      ],
    };
    const out = normalizeTo1000(tri);
    const b = pathBounds(out);
    expect(b.minX).toBeCloseTo(0, 3);
    expect(b.maxX).toBeCloseTo(1000, 3);
    expect(b.minY).toBeCloseTo(0, 3);
    expect(b.maxY).toBeCloseTo(1000, 3); // apex at the top after the flip
  });
});

describe("scaleAndCenter", () => {
  test("fits and centers a y-up path without flipping", () => {
    const out = scaleAndCenter(square);
    const b = pathBounds(out);
    expect(b.width).toBeCloseTo(1000, 3);
    expect(b.height).toBeCloseTo(500, 3);
    expect(b.minX).toBeCloseTo(0, 3);
    expect(b.minY).toBeCloseTo(250, 3); // centered vertically
  });
});

describe("flattenPath", () => {
  test("subdivides a cubic into line segments", () => {
    const curved: GlyphPath = {
      glyph: "C",
      upem: 1000,
      subPaths: [
        {
          commands: [
            { type: "M", x: 0, y: 0 },
            { type: "C", c1x: 0, c1y: 500, c2x: 500, c2y: 500, x: 500, y: 0 },
            { type: "Z" },
          ],
        },
      ],
    };
    const flat = flattenPath(curved, 16);
    const cmds = flat.subPaths[0].commands;
    expect(cmds.every((c) => c.type === "M" || c.type === "L" || c.type === "Z")).toBe(true);
    expect(cmds.filter((c) => c.type === "L").length).toBe(16);
  });
});

describe("closeContours", () => {
  test("replaces a duplicated closing L with Z", () => {
    const open: GlyphPath = {
      glyph: "O",
      upem: 1000,
      subPaths: [
        {
          commands: [
            { type: "M", x: 0, y: 0 },
            { type: "L", x: 100, y: 0 },
            { type: "L", x: 100, y: 100 },
            { type: "L", x: 0, y: 0 },
          ],
        },
      ],
    };
    const closed = closeContours(open);
    expect(closed.subPaths[0].commands.at(-1)).toEqual({ type: "Z" });
    expect(closed.subPaths[0].commands.filter((c) => c.type === "L").length).toBe(2);
  });
});

describe("fromOpenTypePath", () => {
  test("converts opentype commands (x1/y1/x2/y2) and normalizes", () => {
    const glyph = fromOpenTypePath(
      [
        { type: "M", x: 900, y: 0 },
        { type: "L", x: 100, y: 0 },
        { type: "L", x: 500, y: -800 },
      ],
      "A",
    );
    expect(glyph.glyph).toBe("A");
    const b = pathBounds(glyph);
    expect(b.width).toBeCloseTo(1000, 3);
    expect(b.maxY).toBeCloseTo(1000, 3);
  });
});
