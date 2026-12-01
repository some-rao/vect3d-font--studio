import { useEffect, useRef } from "react";
import type { GridCell, GridStyleDNA } from "@vect3d/shared";
import { cellPolygon, dedupeCells } from "@vect3d/grid-font-engine";

const SIZE = 480;
const SCALE = SIZE / 1000;

const cellKey = (c: { x: number; y: number }) => `${c.x},${c.y}`;

/**
 * Interactive grid paint canvas for one glyph. Shows the lattice faintly and
 * the active cells filled; pointer down toggles a cell (active → erase mode,
 * inactive → add mode) and dragging paints further cells in that same mode.
 * Cell polygons come from the engine (1000-box UPEM, y-up) and are flipped
 * onto the canvas.
 *
 * Performance: the lattice (up to 32x32 outlines) is rendered once into an
 * offscreen canvas and only rebuilt when the grid geometry changes. A paint
 * stroke redraws with one `drawImage` plus a single batched fill path, and
 * updates the canvas optimistically before the store round-trip — so
 * dragging tracks the pointer instead of the React render cycle.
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
  const keySetRef = useRef<Set<string>>(new Set(cells.map(cellKey)));
  const latticeRef = useRef<HTMLCanvasElement | null>(null);
  const dnaRef = useRef(dna);
  dnaRef.current = dna;

  const traceCell = (
    ctx: CanvasRenderingContext2D,
    cell: { x: number; y: number },
    style: GridStyleDNA,
  ) => {
    const poly = cellPolygon({ ...cell, active: true }, style);
    if (poly.length < 3) return;
    poly.forEach(([px, py], i) => {
      const sx = px * SCALE;
      const sy = SIZE - py * SCALE;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
  };

  const draw = (next: GridCell[]) => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const style = dnaRef.current;
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (latticeRef.current) ctx.drawImage(latticeRef.current, 0, 0);
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    for (const cell of next) {
      if (cell.x < 0 || cell.y < 0 || cell.x >= style.resolution || cell.y >= style.resolution) {
        continue;
      }
      traceCell(ctx, cell, style);
    }
    ctx.fill();
  };

  // The lattice depends on grid geometry only — never on the painted cells.
  const latticeKey = `${dna.topology}|${dna.resolution}|${dna.cellGap}|${dna.cornerRadius}`;

  useEffect(() => {
    const style = dnaRef.current;
    const off = document.createElement("canvas");
    off.width = SIZE;
    off.height = SIZE;
    const octx = off.getContext("2d");
    if (octx) {
      octx.strokeStyle = "#e2e8f0";
      octx.lineWidth = 1;
      octx.beginPath();
      for (let y = 0; y < style.resolution; y++) {
        for (let x = 0; x < style.resolution; x++) traceCell(octx, { x, y }, style);
      }
      octx.stroke();
      latticeRef.current = off;
    }
    draw(cellsRef.current);
  }, [latticeKey]);

  useEffect(() => {
    cellsRef.current = cells;
    keySetRef.current = new Set(cells.map(cellKey));
    draw(cells);
  }, [cells]);

  const cellAt = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = ref.current;
    if (!canvas) return null;
    const style = dnaRef.current;
    const cellSize = 1000 / style.resolution;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * SIZE;
    const py = ((e.clientY - rect.top) / rect.height) * SIZE;
    const x = Math.floor((px / SIZE) * 1000 / cellSize);
    const y = Math.floor(((SIZE - py) / SIZE) * 1000 / cellSize);
    if (x < 0 || y < 0 || x >= style.resolution || y >= style.resolution) return null;
    return { x, y };
  };

  const applyToCell = (target: { x: number; y: number }, mode: "add" | "erase") => {
    const current = cellsRef.current;
    const key = cellKey(target);
    const present = keySetRef.current.has(key);
    if ((mode === "add" && present) || (mode === "erase" && !present)) return;
    let next: GridCell[];
    if (mode === "add") {
      next = dedupeCells([...current, { x: target.x, y: target.y, active: true }]);
    } else {
      next = current.filter((c) => c.x !== target.x || c.y !== target.y);
    }
    cellsRef.current = next;
    keySetRef.current = new Set(next.map(cellKey));
    draw(next); // optimistic: the stroke tracks the pointer, not the store
    onCellsChange(next);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const target = cellAt(e);
    if (!target) return;
    e.preventDefault();
    ref.current?.setPointerCapture(e.pointerId);
    const present = keySetRef.current.has(cellKey(target));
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
      onLostPointerCapture={endPaint}
      className="max-w-full h-auto rounded-lg border bg-white shadow-sm cursor-crosshair touch-none"
      aria-label={`Grid builder for glyph ${glyph}. Click or drag to paint cells.`}
    />
  );
}
