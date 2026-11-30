import { useRef } from "react";
import { useStudioStore } from "../store/useStudioStore";

/**
 * Extrusion Joystick — drag the handle on a 2D pad. Vertical = extrusion
 * depth (0–200 UPEM), horizontal = perspective taper (0–0.5).
 */
export default function ExtrusionJoystick() {
  const extrusion = useStudioStore((s) => s.view.extrusion);
  const taper = useStudioStore((s) => s.view.taper);
  const setView = useStudioStore((s) => s.setView);
  const padRef = useRef<HTMLDivElement>(null);
  const W = 160;
  const H = 160;

  const updateFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const fx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const fy = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setView({
      taper: Math.round(fx * 0.5 * 100) / 100,
      extrusion: Math.round((1 - fy) * 200),
    });
  };

  return (
    <div>
      <p className="text-sm mb-1">
        Extrusion joystick — depth {extrusion}, taper {taper.toFixed(2)}
      </p>
      <div
        ref={padRef}
        className="relative rounded-lg border bg-white cursor-pointer touch-none"
        style={{ width: W, height: H }}
        onPointerDown={(e) => {
          (e.target as HTMLDivElement).setPointerCapture(e.pointerId);
          updateFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateFromPointer(e);
        }}
      >
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-px h-full bg-slate-200" />
          <div className="h-px w-full bg-slate-200 absolute" />
        </div>
        <div
          className="absolute w-4 h-4 rounded-full bg-slate-900 pointer-events-none"
          style={{
            left: `${(taper / 0.5) * (W - 16) + 8 - 8}px`,
            top: `${(1 - extrusion / 200) * (H - 16) + 8 - 8}px`,
          }}
        />
      </div>
      <p className="text-xs text-slate-500 mt-1">drag: up = deeper, right = more taper</p>
    </div>
  );
}
