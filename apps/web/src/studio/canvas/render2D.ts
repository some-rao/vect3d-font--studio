import type { GlyphPath, MaterialPresetId } from "@vect3d/shared";
import {
  buildGlyph3D,
  glyphPathToPolygons,
  paintWall,
  topFacePolys,
  wallLightIntensity,
} from "@vect3d/geometry-engine";

export interface Render2DOpts {
  depth: number;
  bevel: number;
  taper: number;
  azimuth: number;
  elevation: number;
  material: MaterialPresetId;
  wireframe: boolean;
}

/**
 * Render one glyph's 2.5D view onto a 2D canvas (walls + top face, lit by
 * azimuth/elevation). Moved out of GeometryLab so the Studio's hero specimen
 * and the lab pages share one renderer.
 */
export function renderGlyph2D(canvas: HTMLCanvasElement, glyph: GlyphPath, opts: Render2DOpts): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { depth, bevel, taper, azimuth, elevation, material, wireframe } = opts;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const scale = Math.min(W, H) / 1300;
  const toScreen = (x: number, y: number): [number, number] => [
    (x - 500) * scale + W / 2,
    H / 2 - (y - 500) * scale,
  ];
  const trace = (poly: number[][]) => {
    poly.forEach(([x, y], i) => {
      const [sx, sy] = toScreen(x, y);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
  };
  if (wireframe) {
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    for (const poly of glyphPathToPolygons(glyph)) {
      ctx.beginPath();
      trace(poly);
      ctx.stroke();
    }
    return;
  }
  const g3d = buildGlyph3D(glyph, { depth, bevelDepth: bevel, taper }, azimuth, elevation);
  g3d.walls.forEach((wall, i) => {
    const n = g3d.normals[i * 4];
    const light = wallLightIntensity(n, azimuth, elevation);
    const paint = paintWall(material, light);
    ctx.beginPath();
    trace(wall.poly);
    ctx.globalAlpha = paint.alpha;
    ctx.fillStyle = paint.base;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (paint.dotDensity > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = `rgba(24, 24, 27, ${paint.dotDensity.toFixed(2)})`;
      const step = 8;
      // Iterate only the wall's screen-space bounding box. The old loop
      // scanned the whole canvas for every wall, which made the halftone
      // material orders of magnitude slower than the others.
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const [x, y] of wall.poly) {
        const [sx, sy] = toScreen(x, y);
        if (sx < minX) minX = sx;
        if (sy < minY) minY = sy;
        if (sx > maxX) maxX = sx;
        if (sy > maxY) maxY = sy;
      }
      const gx0 = Math.max(0, Math.floor(minX / step) * step);
      const gy0 = Math.max(0, Math.floor(minY / step) * step);
      const gx1 = Math.min(W, Math.ceil(maxX / step) * step);
      const gy1 = Math.min(H, Math.ceil(maxY / step) * step);
      for (let gx = gx0; gx <= gx1; gx += step) {
        for (let gy = gy0; gy <= gy1; gy += step) {
          if ((gx / step + gy / step) % 2 === 0) {
            ctx.beginPath();
            ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }
    ctx.strokeStyle = paint.edge;
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  const tops = topFacePolys(glyph, { depth, bevelDepth: bevel, taper });
  for (const poly of tops) {
    ctx.beginPath();
    trace(poly);
    ctx.fillStyle = material === "glassPuff" ? "rgba(147, 197, 253, 0.35)" : "#f1f5f9";
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

/**
 * Fill a glyph's flat outline (no extrusion) inside a square region — used by
 * the alphabet grid and the paint canvas preview. Even-odd fill so holes
 * (opposite-winding subPaths) stay empty.
 */
export function drawGlyphOutline(
  ctx: CanvasRenderingContext2D,
  path: GlyphPath,
  x0: number,
  y0: number,
  size: number,
): void {
  const scale = size / 1000;
  ctx.beginPath();
  for (const poly of glyphPathToPolygons(path)) {
    poly.forEach(([x, y], i) => {
      const sx = x0 + x * scale;
      const sy = y0 + size - y * scale;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
  }
  ctx.fill("evenodd");
}
