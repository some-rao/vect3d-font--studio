import { useEffect, useRef } from "react";
import type { GlyphPath, MaterialPresetId } from "@vect3d/shared";
import { renderGlyph2D } from "../canvas/render2D";
import type { StudioView } from "../store/useStudioStore";

/** The large 2.5D specimen of the selected glyph. */
export default function HeroSpecimen({
  glyph,
  view,
  material,
  label,
}: {
  glyph: GlyphPath;
  view: StudioView;
  material: MaterialPresetId;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) {
      renderGlyph2D(ref.current, glyph, {
        depth: view.extrusion,
        bevel: view.bevel,
        taper: view.taper,
        azimuth: view.azimuth,
        elevation: view.elevation,
        material,
        wireframe: false,
      });
    }
  }, [glyph, view, material]);

  return (
    <div>
      <canvas ref={ref} width={520} height={520} className="rounded-lg border bg-white shadow-sm" />
      <p className="text-center text-sm mt-2">
        {glyph.glyph} — {material} — {label}
      </p>
    </div>
  );
}
