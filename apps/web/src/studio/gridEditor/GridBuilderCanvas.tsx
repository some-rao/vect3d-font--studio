import { useEffect, useRef } from "react";
import type { GridCell, GridStyleDNA } from "@vect3d/shared";
import { cellPolygon, dedupeCells } from "@vect3d/grid-font-engine";

const SIZE = 480;

/**
 * Interactive grid paint canvas for one glyph. Shows the lattice faintly and
 * the active cells filled; pointer down toggles a cell (active → erase mode,
 * inactive → add mode) and dragging paints further cells in that same mode.
 * Cell polygons come from the engine (1000-box UPEM, y-up) and are flipped
 * onto the canvas.
 */
export default function GridBuilderCanvas({
  glyph,
  cells,
  dna,
  onCellsChange,
}: {
  glyph: string;
  cells: GridCell[];
  dna: GridStyleDNA;
  onCellsChange: (cells: GridCell[]) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paintMode = useRef<"add" | "erase" | null>(null);
  const cellsRef = useRef(cells);
  cellsRef.current = cells;

  const resolution = dna.resolution;
  const cellSize = 1000 / resolution;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = SIZE / 1000;
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Faint lattice: every cell's polygon outline.
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    for (let y = 0; y < resolution; y++) {
      for (let x = 0; x < resolution; x++) {
        const poly = cellPolygon({ x, y, active: true }, dna);
        ctx.beginPath();
        poly.forEach(([px, py], i) => {
          const sx = px * scale;
          const sy = SIZE - py * scale;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Active cells, filled.
    ctx.fillStyle = "#0f172a";
    for (const cell of cells) {
      const poly = cellPolygon(cell, dna);
      ctx.beginPath();
      poly.forEach(([px, py], i) => {
        const sx = px * scale;
        const sy = SIZE - py * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
    }
  }, [cells, dna, resolution]);

  const cellAt = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = ref.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * SIZE;
    const py = ((e.clientY - rect.top) / rect.height) * SIZE;
    const x = Math.floor((px / SIZE) * 1000 / cellSize);
    const y = Math.floor(((SIZE - py) / SIZE) * 1000 / cellSize);
    if (x < 0 || y < 0 || x >= resolution || y >= resolution) return null;
    return { x, y };
  };

  const applyToCell = (target: { x: number; y: number }, mode: "add" | "erase") => {
    const current = cellsRef.current;
    const key = `${target.x},${target.y}`;
    const present = current.some((c) => `${c.x},${c.y}` === key);
    if ((mode === "add" && present) || (mode === "erase" && !present)) return;
    const next =
      mode === "add"
        ? [...current, { x: target.x, y: target.y, active: true }]
        : current.filter((c) => `${c.x},${c.y}` !== key);
    onCellsChange(dedupeCells(next));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const target = cellAt(e);
    if (!target) return;
    e.preventDefault();
    ref.current?.setPointerCapture(e.pointerId);
    const present = cellsRef.current.some((c) => c.x === target.x && c.y === target.y);
    paintMode.current = present ? "erase" : "add";
    applyToCell(target, paintMode.current);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!paintMode.current) return;
    const target = cellAt(e);
    if (!target) return;
    applyToCell(target, paintMode.current);
  };

  const endPaint = () => {
    paintMode.current = null;
  };

  return (
    <canvas
      ref={ref}
      width={SIZE}
      height={SIZE}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPaint}
      onPointerCancel={endPaint}
      className="rounded-lg border bg-white shadow-sm cursor-crosshair touch-none"
      aria-label={`Grid builder for glyph ${glyph}`}
    />
  );
}
