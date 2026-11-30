import { describe, expect, test } from "bun:test";
import type { GlyphPath, GridStyleDNA } from "./index";

describe("shared types", () => {
  test("a GlyphPath literal typechecks and holds its shape", () => {
    const path: GlyphPath = {
      glyph: "H",
      upem: 1000,
      subPaths: [{ commands: [{ type: "M", x: 0, y: 0 }, { type: "Z" }] }],
    };
    expect(path.upem).toBe(1000);
    expect(path.subPaths[0].commands[0]).toEqual({ type: "M", x: 0, y: 0 });
  });

  test("a GridStyleDNA literal typechecks", () => {
    const dna: GridStyleDNA = {
      topology: "square",
      resolution: 10,
      cellGap: 1,
      cornerRadius: 0,
      mergeMode: "boolean",
      stemThickness: 2,
      crossbarHeight: 1,
      outerBevel: 1,
      diagonalSteps: 0,
      seeds: ["H", "O"],
    };
    expect(dna.seeds).toEqual(["H", "O"]);
  });
});
