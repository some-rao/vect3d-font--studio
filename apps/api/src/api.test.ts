import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createApp } from "./index";
import { openDb, type Db } from "./db";
import { cellsToPath, propagate } from "@vect3d/grid-font-engine";
import type { FontRecipe, GlyphPath, GridStyleDNA } from "@vect3d/shared";

const DNA: GridStyleDNA = {
  topology: "square",
  resolution: 20,
  cellGap: 0,
  cornerRadius: 0,
  mergeMode: "boolean",
  stemThickness: 2.4,
  crossbarHeight: 2,
  outerBevel: 0,
  diagonalSteps: 0,
  seeds: ["H", "O"],
};

function fixtureProjectBody(name = "Test Font") {
  const cells = propagate(DNA);
  const glyphs: Record<string, GlyphPath> = {};
  for (const g of ["A", "O", "H"]) glyphs[g] = cellsToPath(g, cells[g], DNA);
  return {
    name,
    mode: "grid" as const,
    gridStyle: DNA,
    glyphs,
    glyphOverrides: {},
    two5D: { extrusion: 80, bevelDepth: 0, perspectiveTaper: 0 },
    lighting: { azimuthDeg: 135, elevationDeg: 45 },
    materials: { preset: "chrome" as const, params: {} },
    exportFormats: [],
  };
}

async function createProject(app: ReturnType<typeof createApp>, name = "Test Font") {
  const res = await app.request("/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fixtureProjectBody(name)),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as FontRecipe;
}

const FIXTURE_TTF = resolve(
  import.meta.dir,
  "../../../packages/geometry-engine/tests/fixtures/minimal.ttf",
);

let db: Db;
let exportsDir: string;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  db = openDb(":memory:");
  exportsDir = await mkdtemp(join(tmpdir(), "vect3d-api-test-"));
  app = createApp(db, { exportsDir });
});

afterAll(async () => {
  await rm(exportsDir, { recursive: true, force: true }).catch(() => {});
});

describe("health", () => {
  test("GET /health returns ok", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", service: "vect3d-font-studio-api" });
  });
});

describe("projects CRUD", () => {
  test("create → get → list → patch → delete, with 404s and 400s", async () => {
    const created = await createProject(app, "Crud Font");
    expect(created.id).toBeTruthy();
    expect(created.name).toBe("Crud Font");
    expect(created.glyphs["A"].glyph).toBe("A");

    const get = await app.request(`/projects/${created.id}`);
    expect(get.status).toBe(200);
    expect(((await get.json()) as FontRecipe).name).toBe("Crud Font");

    const missing = await app.request("/projects/does-not-exist");
    expect(missing.status).toBe(404);

    const list = await app.request("/projects");
    expect(list.status).toBe(200);
    const projects = (await list.json()) as FontRecipe[];
    expect(projects.some((p) => p.id === created.id)).toBe(true);

    const patched = await app.request(`/projects/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Renamed Font" }),
    });
    expect(patched.status).toBe(200);
    const patchedBody = (await patched.json()) as FontRecipe;
    expect(patchedBody.name).toBe("Renamed Font");
    expect(patchedBody.glyphs["A"].glyph).toBe("A"); // untouched fields survive

    const badPatch = await app.request(`/projects/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "hybrid" }),
    });
    expect(badPatch.status).toBe(400);

    const patchMissing = await app.request("/projects/does-not-exist", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "x" }),
    });
    expect(patchMissing.status).toBe(404);

    const deleted = await app.request(`/projects/${created.id}`, { method: "DELETE" });
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ deleted: true, id: created.id });

    expect((await app.request(`/projects/${created.id}`)).status).toBe(404);
    expect((await app.request(`/projects/${created.id}`, { method: "DELETE" })).status).toBe(404);
  });

  test("create without a name → 400; bad glyph upem → 400", async () => {
    const noName = await app.request("/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "grid" }),
    });
    expect(noName.status).toBe(400);

    const bad = fixtureProjectBody("Bad");
    (bad.glyphs["A"] as { upem: number }).upem = 999;
    const badGlyph = await app.request("/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bad),
    });
    expect(badGlyph.status).toBe(400);
  });
});

describe("exports", () => {
  test("export lifecycle: create → succeeded → list → get → download artifacts", async () => {
    const project = await createProject(app, "Export Font");
    const res = await app.request(`/projects/${project.id}/exports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formats: ["ot-svg-otf", "svg-sprites", "png-sprites"] }),
    });
    expect(res.status).toBe(200);
    const job = (await res.json()) as {
      id: string;
      status: string;
      artifacts: Array<{ format: string; file: string; sizeBytes: number; sha256: string }>;
      error?: string;
    };
    expect(job.status).toBe("succeeded");
    expect(job.error).toBeUndefined();
    expect(job.artifacts.length).toBeGreaterThanOrEqual(3);
    for (const a of job.artifacts) {
      expect(a.sizeBytes).toBeGreaterThan(0);
      expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    const otf = job.artifacts.find((a) => a.format === "ot-svg-otf");
    expect(otf).toBeTruthy();

    const list = await app.request(`/projects/${project.id}/exports`);
    expect(list.status).toBe(200);
    const jobs = (await list.json()) as Array<{ id: string }>;
    expect(jobs.some((j) => j.id === job.id)).toBe(true);

    const got = await app.request(`/exports/${job.id}`);
    expect(got.status).toBe(200);
    expect(((await got.json()) as { status: string }).status).toBe("succeeded");

    const dl = await app.request(`/exports/${job.id}/artifacts/${otf!.file}`);
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toContain("font/otf");
    expect((await dl.arrayBuffer()).byteLength).toBeGreaterThan(0);

    const svg = await app.request(`/exports/${job.id}/artifacts/sprite.svg`);
    expect(svg.status).toBe(200);
    expect(svg.headers.get("content-type")).toContain("image/svg+xml");

    const png = await app.request(`/exports/${job.id}/artifacts/png/A.png`);
    expect(png.status).toBe(200);
    expect(png.headers.get("content-type")).toContain("image/png");

    const traversal = await app.request(`/exports/${job.id}/artifacts/..%2Fmanifest.json`);
    expect(traversal.status).toBe(404);

    const missingFile = await app.request(`/exports/${job.id}/artifacts/nope.otf`);
    expect(missingFile.status).toBe(404);
  });

  test("bad format → 400; empty formats → 400; missing project → 404; missing job → 404", async () => {
    const project = await createProject(app, "Export Errors");
    const bad = await app.request(`/projects/${project.id}/exports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formats: ["nope"] }),
    });
    expect(bad.status).toBe(400);

    const empty = await app.request(`/projects/${project.id}/exports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formats: [] }),
    });
    expect(empty.status).toBe(400);

    const missingProject = await app.request("/projects/does-not-exist/exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formats: ["ot-svg-otf"] }),
    });
    expect(missingProject.status).toBe(404);

    expect((await app.request("/exports/does-not-exist")).status).toBe(404);
  });
});

describe("uploads", () => {
  test("valid .ttf → 201 with parsed glyphs; list + get round-trip", async () => {
    const buf = await Bun.file(FIXTURE_TTF).arrayBuffer();
    const fd = new FormData();
    fd.append("file", new File([buf], "minimal.ttf", { type: "font/ttf" }));
    const res = await app.request("/uploads", { method: "POST", body: fd });
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      id: string;
      fileName: string;
      sizeBytes: number;
      glyphCount: number;
      glyphs: GlyphPath[];
    };
    expect(body.fileName).toBe("minimal.ttf");
    expect(body.sizeBytes).toBe(buf.byteLength);
    expect(body.glyphCount).toBeGreaterThanOrEqual(1);
    expect(body.glyphs.some((g) => g.glyph === "A")).toBe(true);

    const list = await app.request("/uploads");
    expect(list.status).toBe(200);
    const uploads = (await list.json()) as Array<{ id: string }>;
    expect(uploads.some((u) => u.id === body.id)).toBe(true);

    const got = await app.request(`/uploads/${body.id}`);
    expect(got.status).toBe(200);
    expect(((await got.json()) as { glyphCount: number }).glyphCount).toBe(body.glyphCount);

    expect((await app.request("/uploads/does-not-exist")).status).toBe(404);
  });

  test("oversized, bad magic, wrong extension, missing file → 400", async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.ttf", {
      type: "font/ttf",
    });
    const fdBig = new FormData();
    fdBig.append("file", big);
    expect((await app.request("/uploads", { method: "POST", body: fdBig })).status).toBe(400);

    const bad = new File([new TextEncoder().encode("NOPE")], "bad.ttf", { type: "font/ttf" });
    const fdBad = new FormData();
    fdBad.append("file", bad);
    expect((await app.request("/uploads", { method: "POST", body: fdBad })).status).toBe(400);

    const buf = await Bun.file(FIXTURE_TTF).arrayBuffer();
    const wrongExt = new File([buf], "font.txt", { type: "text/plain" });
    const fdExt = new FormData();
    fdExt.append("file", wrongExt);
    expect((await app.request("/uploads", { method: "POST", body: fdExt })).status).toBe(400);

    const empty = new FormData();
    expect((await app.request("/uploads", { method: "POST", body: empty })).status).toBe(400);
  });
});
