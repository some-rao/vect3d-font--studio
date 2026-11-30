import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { MAX_FONT_BYTES, parseUploadedFont, validateFontBytes } from "./upload";
import { pathBounds } from "./normalize";

const fixture = readFileSync(new URL("../tests/fixtures/minimal.ttf", import.meta.url));

describe("parseUploadedFont", () => {
  test("valid TTF fixture round-trips: A bounds in [0,1000], o keeps its hole", () => {
    const glyphs = parseUploadedFont(fixture, ["A", "o"]);
    const a = glyphs.find((g) => g.glyph === "A");
    expect(a).toBeDefined();
    const b = pathBounds(a!);
    expect(b.minX).toBeGreaterThanOrEqual(0);
    expect(b.maxX).toBeLessThanOrEqual(1000);
    expect(b.minY).toBeGreaterThanOrEqual(0);
    expect(b.maxY).toBeLessThanOrEqual(1000);
    expect(b.maxX - b.minX).toBeCloseTo(1000, 0); // triangle spans the full width
    expect(b.maxY).toBeCloseTo(1000, 0); // apex at the top after the y-flip
    const o = glyphs.find((g) => g.glyph === "o");
    expect(o).toBeDefined();
    expect(o!.subPaths.length).toBe(2); // hole preserved
  });

  test("chars missing from the font are skipped", () => {
    const glyphs = parseUploadedFont(fixture, ["A", "Z"]);
    expect(glyphs.map((g) => g.glyph)).toEqual(["A"]);
  });
});

describe("validateFontBytes", () => {
  test("invalid magic bytes throw", () => {
    const bad = new TextEncoder().encode("hello world, not a font").buffer as ArrayBuffer;
    expect(() => validateFontBytes(bad)).toThrow(/magic/);
  });

  test("oversize files throw even with valid magic", () => {
    const big = new Uint8Array(MAX_FONT_BYTES + 1);
    big[0] = 0x00;
    big[1] = 0x01;
    big[2] = 0x00;
    big[3] = 0x00;
    expect(() => validateFontBytes(big)).toThrow(/5MB/);
  });

  test("empty input throws", () => {
    expect(() => validateFontBytes(new Uint8Array(0))).toThrow();
  });
});
