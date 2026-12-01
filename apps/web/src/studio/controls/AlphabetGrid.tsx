import { useEffect, useRef } from "react";
import type { GlyphPath } from "@vect3d/shared";
import { drawGlyphOutline } from "../canvas/render2D";

const GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

/** 6×6 alphabet grid — click a glyph to select it. */
export default function AlphabetGrid({
  outlines,
  selected,
  onSelect,
}: {
  outlines: Record<string, GlyphPath>;
  selected: string;
  onSelect: (glyph: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const W = canvas.width;
    const cell = W / 6;
    const pad = 8;
    ctx.clearRect(0, 0, W, canvas.height);
    ctx.fillStyle = "#0f172a";
    GLYPHS.forEach((glyph, i) => {
      const outline = outlines[glyph];
      if (!outline) return;
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x0 = col * cell + pad;
      const y0 = row * cell + pad;
      const size = cell - pad * 2;
      drawGlyphOutline(ctx, outline, x0, y0, size);
      if (glyph === selected) {
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 2;
        ctx.strokeRect(col * cell + 2, row * cell + 2, cell - 4, cell - 4);
      }
    });
  }, [outlines, selected]);

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = ref.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const col = Math.floor(x / (canvas.width / 6));
    const row = Math.floor(y / (canvas.height / 6));
    const idx = row * 6 + col;
    if (idx >= 0 && idx < GLYPHS.length && outlines[GLYPHS[idx]]) {
      onSelect(GLYPHS[idx]);
    }
  };

  return (
    <canvas
      ref={ref}
      width={480}
      height={480}
      onClick={onClick}
      className="max-w-full h-auto rounded-lg border bg-white shadow-sm cursor-pointer"
      aria-label={`Alphabet preview, ${selected} selected. Click a glyph to select it.`}
    />
  );
}
