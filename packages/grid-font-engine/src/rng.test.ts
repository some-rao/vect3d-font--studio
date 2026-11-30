import { describe, expect, test } from "bun:test";
import { dnaFingerprint, fnv1a, mulberry32, rngFromString } from "./rng";
import type { GridStyleDNA } from "@vect3d/shared";

const testDNA: GridStyleDNA = {
  topology: "square",
  resolution: 20,
  cellGap: 0,
  cornerRadius: 0,
  mergeMode: "boolean",
  stemThickness: 2.4,
  crossbarHeight: 2,
  outerBevel: 0,
  diagonalSteps: 0,
  seeds: ["H", "O"],
};

describe("fnv1a", () => {
  test("same string hashes the same", () => {
    expect(fnv1a("vect3d:test")).toBe(fnv1a("vect3d:test"));
  });

  test("different strings hash differently", () => {
    expect(fnv1a("vect3d:a")).not.toBe(fnv1a("vect3d:b"));
  });

  test("returns an unsigned 32-bit integer", () => {
    const h = fnv1a("hello");
    expect(Number.isInteger(h)).toBe(true);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(4294967296);
  });
});

describe("mulberry32", () => {
  test("same seed gives the same sequence", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  test("different seeds give different sequences", () => {
    const a = mulberry32(1)();
    const b = mulberry32(2)();
    expect(a).not.toBe(b);
  });

  test("values are in [0, 1)", () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("rngFromString", () => {
  test("same string gives the same sequence", () => {
    const a = rngFromString("vect3d:seed");
    const b = rngFromString("vect3d:seed");
    expect(Array.from({ length: 5 }, () => a())).toEqual(Array.from({ length: 5 }, () => b()));
  });
});

describe("dnaFingerprint", () => {
  test("same DNA fingerprints the same", () => {
    expect(dnaFingerprint(testDNA)).toBe(dnaFingerprint({ ...testDNA }));
  });

  test("different resolution fingerprints differently", () => {
    expect(dnaFingerprint(testDNA)).not.toBe(dnaFingerprint({ ...testDNA, resolution: 21 }));
  });

  test("different topology fingerprints differently", () => {
    expect(dnaFingerprint(testDNA)).not.toBe(dnaFingerprint({ ...testDNA, topology: "dot" }));
  });
});
