import type { GridStyleDNA } from "@vect3d/shared";

/**
 * Seeded RNG (PLAN.md §6.5): mulberry32 over a 32-bit FNV-1a hash.
 * Seeded RNG only — no unseeded randomness anywhere in the engines.
 * Determinism is enforced by the repo-wide `bun run audit:random` grep.
 */

/** 32-bit FNV-1a hash of a string (unsigned). */
export function fnv1a(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: a small, fast, deterministic PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic RNG seeded from a string. */
export function rngFromString(str: string): () => number {
  return mulberry32(fnv1a(str));
}

/**
 * Stable fingerprint of a DNA (fixed field order, so the same DNA always
 * produces the same string). Used to seed propagation and to key caches.
 */
export function dnaFingerprint(dna: GridStyleDNA): string {
  return JSON.stringify([
    dna.topology,
    dna.resolution,
    dna.cellGap,
    dna.cornerRadius,
    dna.mergeMode,
    dna.stemThickness,
    dna.crossbarHeight,
    dna.outerBevel,
    dna.diagonalSteps,
    dna.seeds.join(","),
  ]);
}
