/**
 * audit:random — determinism gate.
 *
 * Fails if engine/UI/compiler source calls `Math.random`. All randomness in
 * this repo must come from the seeded RNG (`fnv1a` + `mulberry32`), and the
 * generated fonts must be byte-identical run to run.
 *
 * This used to be a `grep` one-liner, which silently passed on Windows where
 * `grep` is not on PATH. Scanning in TypeScript makes the gate portable.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["packages", "apps", "workers"];
const EXTENSIONS = new Set([".ts", ".tsx", ".py"]);
const IGNORED = new Set(["node_modules", "dist", "build", "__pycache__", ".git"]);
const NEEDLE = "Math.random";

function* walk(dir: string): Generator<string> {
  let entries: ReturnType<typeof readdirSync>;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (IGNORED.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

const matches: string[] = [];
for (const root of ROOTS) {
  for (const path of walk(root)) {
    const dot = path.lastIndexOf(".");
    if (dot === -1 || !EXTENSIONS.has(path.slice(dot))) continue;
    const lines = readFileSync(path, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (line.includes(NEEDLE)) matches.push(`${path}:${i + 1}:${line.trim()}`);
    });
  }
}

if (matches.length > 0) {
  console.error(`Found ${NEEDLE} in deterministic code:`);
  for (const match of matches) console.error(`  ${match}`);
  process.exit(1);
}

console.log(`audit:random: no ${NEEDLE} in ${ROOTS.join(", ")} (seeded RNG only)`);
