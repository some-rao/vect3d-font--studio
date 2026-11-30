import type { MaterialParams, MaterialPresetId } from "@vect3d/shared";

/**
 * Pure-data shading for one wall. geometry-engine has no DOM, so materials
 * return colors (not CanvasGradient objects) — the renderer turns them into
 * canvas fills. Deterministic: same (preset, light, params) → same output.
 */
export interface WallPaint {
  base: string;
  edge: string;
  /** 0..1 — halftone dot coverage (0 for every preset except halftonePop). */
  dotDensity: number;
  /** 0..1 — fill opacity. */
  alpha: number;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function lerpColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export function materialDefaults(preset: MaterialPresetId): MaterialParams {
  switch (preset) {
    case "chrome":
      return { roughness: 0.2, metalness: 1 };
    case "liquidMetal":
      return { viscosity: 0.6, metalness: 1 };
    case "glassPuff":
      return { puff: 0.5, opacity: 0.4 };
    case "celShaded":
      return { bands: 3 };
    case "halftonePop":
      return { dotSize: 2, density: 0.8 };
  }
}

/** Shade one wall for the given light intensity (0..1). */
export function paintWall(
  preset: MaterialPresetId,
  light: number,
  params?: MaterialParams,
): WallPaint {
  const l = clamp01(light);
  const p = params ?? materialDefaults(preset);
  switch (preset) {
    case "chrome":
      return {
        base: lerpColor("#6b7280", "#f8fafc", l),
        edge: lerpColor("#374151", "#e2e8f0", l),
        dotDensity: 0,
        alpha: 1,
      };
    case "liquidMetal": {
      const t = l * l;
      return {
        base: lerpColor("#0f172a", "#7dd3fc", t),
        edge: lerpColor("#020617", "#bae6fd", t),
        dotDensity: 0,
        alpha: 1,
      };
    }
    case "glassPuff": {
      const opacity = typeof p.opacity === "number" ? p.opacity : 0.4;
      const alpha = clamp01(opacity * (0.5 + l));
      return { base: rgba("#93c5fd", alpha), edge: "rgba(255, 255, 255, 0.8)", dotDensity: 0, alpha };
    }
    case "celShaded": {
      const bands = typeof p.bands === "number" ? Math.max(1, Math.round(p.bands)) : 3;
      const idx = Math.min(bands - 1, Math.floor(l * bands));
      const palette = ["#1e293b", "#475569", "#94a3b8", "#f1f5f9"];
      const edgePalette = ["#0f172a", "#1e293b", "#475569", "#cbd5e1"];
      const i = Math.min(idx, palette.length - 1);
      return { base: palette[i], edge: edgePalette[i], dotDensity: 0, alpha: 1 };
    }
    case "halftonePop":
      return {
        base: lerpColor("#f43f5e", "#fde047", l),
        edge: "#18181b",
        dotDensity: clamp01((1 - l) * 0.9),
        alpha: 1,
      };
  }
}
