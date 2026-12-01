import { useEffect, useRef } from "react";
import { useStudioStore } from "../store/useStudioStore";
import { lightOrbFromOffset, lightOrbPosition } from "../canvas/lights";

const SIZE = 132;
const RADIUS = SIZE / 2 - 16; // leaves room for the 7px dot at the rim

/**
 * Light Orb — drag the dot to set the light. Angle = azimuth, distance from
 * the center = elevation (center = overhead, rim = horizon).
 */
export default function LightOrb() {
  const azimuth = useStudioStore((s) => s.view.azimuth);
  const elevation = useStudioStore((s) => s.view.elevation);
  const setView = useStudioStore((s) => s.setView);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const c = SIZE / 2;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.beginPath();
    ctx.arc(c, c, RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, RADIUS / 2, 0, Math.PI * 2);
    ctx.strokeStyle = "#e2e8f0";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c - RADIUS, c);
    ctx.lineTo(c + RADIUS, c);
    ctx.moveTo(c, c - RADIUS);
    ctx.lineTo(c, c + RADIUS);
    ctx.strokeStyle = "#e2e8f0";
    ctx.stroke();
    const pos = lightOrbPosition(azimuth, elevation, RADIUS);
    ctx.beginPath();
    ctx.arc(c + pos.x, c + pos.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [azimuth, elevation]);

  const updateFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const scale = SIZE / rect.width;
    const dx = (e.clientX - rect.left) * scale - SIZE / 2;
    const dy = (e.clientY - rect.top) * scale - SIZE / 2;
    setView(lightOrbFromOffset(dx, dy, RADIUS));
  };

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Light orb</p>
        <p className="tabular-nums text-xs text-slate-500">
          {azimuth}° / {elevation}°
        </p>
      </div>
      <div className="mt-1 flex justify-center">
        <canvas
          ref={ref}
          width={SIZE}
          height={SIZE}
          className="cursor-pointer touch-none"
          aria-label="Light orb — drag to set light azimuth and elevation"
          onPointerDown={(e) => {
            (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
            updateFromPointer(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) updateFromPointer(e);
          }}
        />
      </div>
      <p className="mt-1 text-center text-[11px] text-slate-400">drag · center = overhead, rim = horizon</p>
    </div>
  );
}
