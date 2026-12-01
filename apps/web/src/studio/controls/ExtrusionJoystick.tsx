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
  const W = 168;
  const H = 140;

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
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Extrusion pad</p>
        <p className="tabular-nums text-xs text-slate-500">
          {extrusion} / {taper.toFixed(2)}
        </p>
      </div>
      <div
        ref={padRef}
        className="relative mt-1 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer touch-none"
        style={{ width: W, height: H }}
        role="application"
        aria-label="Extrusion joystick — drag up for depth, right for taper"
        onPointerDown={(e) => {
          (e.target as HTMLDivElement).setPointerCapture(e.pointerId);
          updateFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateFromPointer(e);
        }}
      >
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-y-0 left-1/2 w-px bg-slate-200" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-slate-200" />
        </div>
        <div
          className="pointer-events-none absolute h-4 w-4 rounded-full bg-slate-900 shadow"
          style={{
            left: `${(taper / 0.5) * (W - 16)}px`,
            top: `${(1 - extrusion / 200) * (H - 16)}px`,
          }}
        />
      </div>
      <p className="mt-1 text-center text-[11px] text-slate-400">up = deeper · right = more taper</p>
    </div>
  );
}
