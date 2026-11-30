import { Bezier } from "bezier-js";
import type { OpenTypePathCommand } from "opentype.js";
import type { GlyphPath, GlyphPathCommand, GlyphSubPath } from "@vect3d/shared";

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

const EPS = 1e-6;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function commandPoints(cmd: GlyphPathCommand): Array<[number, number]> {
  switch (cmd.type) {
    case "M":
    case "L":
      return [[cmd.x, cmd.y]];
    case "C":
      return [
        [cmd.c1x, cmd.c1y],
        [cmd.c2x, cmd.c2y],
        [cmd.x, cmd.y],
      ];
    case "Q":
      return [
        [cmd.cx, cmd.cy],
        [cmd.x, cmd.y],
      ];
    case "Z":
      return [];
  }
}

/** Bounding box over all command points (control points included — a safe superset). */
export function pathBounds(path: GlyphPath): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const sub of path.subPaths) {
    for (const cmd of sub.commands) {
      for (const [x, y] of commandPoints(cmd)) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function mapCommand(
  cmd: GlyphPathCommand,
  fn: (x: number, y: number) => [number, number],
): GlyphPathCommand {
  switch (cmd.type) {
    case "M": {
      const [x, y] = fn(cmd.x, cmd.y);
      return { type: "M", x, y };
    }
    case "L": {
      const [x, y] = fn(cmd.x, cmd.y);
      return { type: "L", x, y };
    }
    case "C": {
      const [c1x, c1y] = fn(cmd.c1x, cmd.c1y);
      const [c2x, c2y] = fn(cmd.c2x, cmd.c2y);
      const [x, y] = fn(cmd.x, cmd.y);
      return { type: "C", c1x, c1y, c2x, c2y, x, y };
    }
    case "Q": {
      const [cx, cy] = fn(cmd.cx, cmd.cy);
      const [x, y] = fn(cmd.x, cmd.y);
      return { type: "Q", cx, cy, x, y };
    }
    case "Z":
      return { type: "Z" };
  }
}

/** Apply a point transform to every coordinate of a path. */
export function mapPath(
  path: GlyphPath,
  fn: (x: number, y: number) => [number, number],
): GlyphPath {
  return {
    ...path,
    subPaths: path.subPaths.map((sub) => ({
      commands: sub.commands.map((cmd) => mapCommand(cmd, fn)),
    })),
  };
}

function firstPoint(sub: GlyphSubPath): [number, number] | null {
  for (const cmd of sub.commands) {
    if (cmd.type === "M" || cmd.type === "L" || cmd.type === "C" || cmd.type === "Q") {
      return [cmd.x, cmd.y];
    }
  }
  return null;
}

function lastPoint(sub: GlyphSubPath): [number, number] | null {
  for (let i = sub.commands.length - 1; i >= 0; i--) {
    const cmd = sub.commands[i];
    if (cmd.type === "M" || cmd.type === "L" || cmd.type === "C" || cmd.type === "Q") {
      return [cmd.x, cmd.y];
    }
  }
  return null;
}

/**
 * Ensure closed contours end with Z. A trailing L that repeats the start
 * point (opentype.js emits these instead of Z) is replaced by Z.
 */
export function closeContours(path: GlyphPath): GlyphPath {
  return {
    ...path,
    subPaths: path.subPaths.map((sub) => {
      const cmds = [...sub.commands];
      const first = firstPoint(sub);
      const last = lastPoint(sub);
      if (
        first &&
        last &&
        Math.abs(first[0] - last[0]) < EPS &&
        Math.abs(first[1] - last[1]) < EPS
      ) {
        if (cmds[cmds.length - 1]?.type === "L") cmds.pop();
        if (cmds[cmds.length - 1]?.type !== "Z") cmds.push({ type: "Z" });
      }
      return { commands: cmds };
    }),
  };
}

/** Subdivide every C/Q curve into fixed-step line segments (deterministic). */
export function flattenPath(path: GlyphPath, cubicSteps = 16, quadSteps = 8): GlyphPath {
  return {
    ...path,
    subPaths: path.subPaths.map((sub) => ({
      commands: flattenSubPath(sub, cubicSteps, quadSteps),
    })),
  };
}

function flattenSubPath(sub: GlyphSubPath, cubicSteps: number, quadSteps: number): GlyphPathCommand[] {
  const out: GlyphPathCommand[] = [];
  let current: [number, number] | null = null;
  for (const cmd of sub.commands) {
    if (cmd.type === "M") {
      out.push(cmd);
      current = [cmd.x, cmd.y];
    } else if (cmd.type === "L") {
      out.push(cmd);
      current = [cmd.x, cmd.y];
    } else if (cmd.type === "C" && current) {
      const curve = new Bezier(
        current[0],
        current[1],
        cmd.c1x,
        cmd.c1y,
        cmd.c2x,
        cmd.c2y,
        cmd.x,
        cmd.y,
      );
      const pts = curve.getLUT(cubicSteps);
      for (let i = 1; i < pts.length; i++) out.push({ type: "L", x: pts[i].x, y: pts[i].y });
      current = [cmd.x, cmd.y];
    } else if (cmd.type === "Q" && current) {
      const curve = new Bezier(current[0], current[1], cmd.cx, cmd.cy, cmd.x, cmd.y);
      const pts = curve.getLUT(quadSteps);
      for (let i = 1; i < pts.length; i++) out.push({ type: "L", x: pts[i].x, y: pts[i].y });
      current = [cmd.x, cmd.y];
    } else if (cmd.type === "Z") {
      out.push(cmd);
      current = null;
    }
  }
  return out;
}

/**
 * Normalize an imported (y-down, e.g. opentype.js getPath) glyph into the
 * canonical 1000 UPEM y-up box: flip y, scale the largest bbox dimension to
 * 1000, translate the bbox min to (0,0), close contours. Only for y-down
 * input — already-y-up paths should use scaleAndCenter instead.
 */
export function normalizeTo1000(path: GlyphPath): GlyphPath {
  const flipped = mapPath(path, (x, y) => [x, -y]);
  const b = pathBounds(flipped);
  if (b.width === 0 && b.height === 0) {
    return closeContours({ ...flipped, upem: 1000 });
  }
  const scale = 1000 / Math.max(b.width, b.height);
  const scaled = mapPath(flipped, (x, y) => [
    round3((x - b.minX) * scale),
    round3((y - b.minY) * scale),
  ]);
  return closeContours({ ...scaled, upem: 1000 });
}

/** Uniformly scale a y-up path to fit `size` (default 1000) and center it. No y-flip. */
export function scaleAndCenter(path: GlyphPath, size = 1000): GlyphPath {
  const b = pathBounds(path);
  if (b.width === 0 && b.height === 0) {
    return closeContours({ ...path, upem: 1000 });
  }
  const scale = size / Math.max(b.width, b.height);
  const ox = (size - b.width * scale) / 2 - b.minX * scale;
  const oy = (size - b.height * scale) / 2 - b.minY * scale;
  const scaled = mapPath(path, (x, y) => [round3(x * scale + ox), round3(y * scale + oy)]);
  return closeContours({ ...scaled, upem: 1000 });
}

/** Convert opentype.js Path commands (x1/y1/x2/y2) into a canonical GlyphPath. */
export function fromOpenTypePath(commands: OpenTypePathCommand[], glyph: string): GlyphPath {
  const subPaths: GlyphSubPath[] = [];
  let current: GlyphPathCommand[] = [];
  for (const cmd of commands) {
    if (cmd.type === "M") {
      if (current.length > 0) subPaths.push({ commands: current });
      current = [{ type: "M", x: cmd.x ?? 0, y: cmd.y ?? 0 }];
    } else if (cmd.type === "L") {
      current.push({ type: "L", x: cmd.x ?? 0, y: cmd.y ?? 0 });
    } else if (cmd.type === "C") {
      current.push({
        type: "C",
        c1x: cmd.x1 ?? 0,
        c1y: cmd.y1 ?? 0,
        c2x: cmd.x2 ?? 0,
        c2y: cmd.y2 ?? 0,
        x: cmd.x ?? 0,
        y: cmd.y ?? 0,
      });
    } else if (cmd.type === "Q") {
      current.push({ type: "Q", cx: cmd.x1 ?? 0, cy: cmd.y1 ?? 0, x: cmd.x ?? 0, y: cmd.y ?? 0 });
    } else if (cmd.type === "Z") {
      current.push({ type: "Z" });
    }
  }
  if (current.length > 0) subPaths.push({ commands: current });
  return normalizeTo1000({ glyph, upem: 1000, subPaths });
}

/** Flatten a path to closed polygons (one per subPath). Last point repeats the first. */
export function glyphPathToPolygons(path: GlyphPath): number[][][] {
  const flat = flattenPath(path);
  return flat.subPaths
    .map((sub) => {
      const pts: number[][] = [];
      for (const cmd of sub.commands) {
        if (cmd.type === "M" || cmd.type === "L") pts.push([cmd.x, cmd.y]);
      }
      if (pts.length > 1) {
        const first = pts[0];
        const last = pts[pts.length - 1];
        if (Math.abs(first[0] - last[0]) > EPS || Math.abs(first[1] - last[1]) > EPS) {
          pts.push([first[0], first[1]]);
        }
      }
      return pts;
    })
    .filter((p) => p.length >= 3);
}
