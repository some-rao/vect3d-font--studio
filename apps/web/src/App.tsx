import { useEffect, useState } from "react";
import GeometryLab from "./pages/GeometryLab";
import GridLab from "./pages/GridLab";
import Studio from "./pages/Studio";

type Tab = "studio" | "grid" | "geometry";

const TABS: Array<{ id: Tab; label: string; hint: string }> = [
  { id: "studio", label: "Studio", hint: "Paint glyphs, preview the 2.5D result, export" },
  { id: "grid", label: "Grid Lab", hint: "Tune the Style DNA that drives every glyph" },
  { id: "geometry", label: "Geometry Lab", hint: "Explore extrusion, lighting and materials" },
];

function tabFromHash(): Tab {
  const hash = window.location.hash.replace(/^#\/?/, "");
  return hash === "grid" || hash === "geometry" ? hash : "studio";
}

function Logo() {
  return (
    <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-900 text-white shadow-sm">
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden
      >
        <path d="M12 3 21 8v8l-9 5-9-5V8l9-5Z" strokeLinejoin="round" />
        <path d="M3 8l9 5 9-5M12 13v8" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>(() => tabFromHash());

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const go = (next: Tab) => {
    if (window.location.hash !== `#/${next}`) window.location.hash = `#/${next}`;
    setTab(next);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Logo />
            <div>
              <p className="text-sm font-semibold leading-tight">Vect3D Font Studio</p>
              <p className="text-[11px] leading-tight text-slate-500">2.5D grid typography</p>
            </div>
          </div>

          <nav aria-label="Sections" className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={tab === item.id ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  tab === item.id
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <p className="ml-auto hidden text-xs text-slate-500 lg:block">
            {TABS.find((item) => item.id === tab)?.hint}
          </p>
        </div>
      </header>

      <main>
        {tab === "studio" ? (
          <Studio />
        ) : tab === "grid" ? (
          <GridLab onNavigate={go} />
        ) : (
          <GeometryLab onNavigate={go} />
        )}
      </main>
    </div>
  );
}
