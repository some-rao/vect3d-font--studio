import { useEffect, useRef } from "react";
import { useStudioStore } from "../store/useStudioStore";
import { lightOrbFromOffset, lightOrbPosition } from "../canvas/lights";

/**
 * Light Orb — drag the dot to set the light. Angle = azimuth, distance from
 * the center = elevation (center = overhead, rim = horizon).
 */
export default function LightOrb() {
  const azimuth = useStudioStore((s) => s.view.azimuth);
  const elevation = useStudioStore((s) => s.view.elevation);
  const setView = useStudioStore((s) => s.setView);
  const ref = useRef<HTMLCanvasElement>(null);
  const size = 120;
  const radius = size / 2 - 6;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#f1f5f9";
    ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, radius / 2, 0, Math.PI * 2);
    ctx.strokeStyle = "#cbd5e1";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c - radius, c);
    ctx.lineTo(c + radius, c);
    ctx.moveTo(c, c - radius);
    ctx.lineTo(c, c + radius);
    ctx.strokeStyle = "#e2e8f0";
    ctx.stroke();
    const pos = lightOrbPosition(azimuth, elevation, radius);
    ctx.beginPath();
    ctx.arc(c + pos.x, c + pos.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.strokeStyle = "#92400e";
    ctx.stroke();
  }, [azimuth, elevation, radius]);

  const updateFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = e.clientX - rect.left - size / 2;
    const dy = e.clientY - rect.top - size / 2;
    setView(lightOrbFromOffset(dx, dy, radius));
  };

  return (
    <div>
      <p className="text-sm mb-1">
        Light — azimuth {azimuth}°, elevation {elevation}°
      </p>
      <canvas
        ref={ref}
        width={size}
        height={size}
        className="cursor-pointer rounded-full"
        onPointerDown={(e) => {
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
          updateFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateFromPointer(e);
        }}
      />
    </div>
  );
}
