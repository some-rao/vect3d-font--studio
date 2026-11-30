import { useState } from "react";
import GeometryLab from "./pages/GeometryLab";
import GridLab from "./pages/GridLab";
import Studio from "./pages/Studio";

export default function App() {
  const [tab, setTab] = useState<"studio" | "grid" | "geometry">("studio");
  return (
    <div>
      <nav className="flex gap-2 px-6 pt-4 bg-slate-50">
        <button
          onClick={() => setTab("studio")}
          className={`rounded border px-3 py-1 text-sm ${tab === "studio" ? "bg-slate-900 text-white" : "bg-white"}`}
        >
          Studio (Phase 3)
        </button>
        <button
          onClick={() => setTab("grid")}
          className={`rounded border px-3 py-1 text-sm ${tab === "grid" ? "bg-slate-900 text-white" : "bg-white"}`}
        >
          Grid Lab (Phase 2)
        </button>
        <button
          onClick={() => setTab("geometry")}
          className={`rounded border px-3 py-1 text-sm ${tab === "geometry" ? "bg-slate-900 text-white" : "bg-white"}`}
        >
          Geometry Lab (Phase 1)
        </button>
      </nav>
      {tab === "studio" ? <Studio /> : tab === "grid" ? <GridLab /> : <GeometryLab />}
    </div>
  );
}
