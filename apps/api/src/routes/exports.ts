import { rm } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { Hono, type Context } from "hono";
import { desc, eq } from "drizzle-orm";
import { exportJobs, projects } from "../db/schema";
import type { Db } from "../db";
import { createExportSchema, zodMessage } from "../validate";
import { parseExportJob, parseProject } from "../lib/rows";
import { runCompile } from "../lib/compile";
import type { FontRecipe } from "@vect3d/shared";

const CONTENT_TYPES: Record<string, string> = {
  ".otf": "font/otf",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
};

function contentTypeFor(file: string): string {
  const ext = file.slice(file.lastIndexOf(".")).toLowerCase();
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

/** Export jobs: compile a project's recipe into font artifacts (Phase 4 compiler). */
export function createExportsRoutes(db: Db, exportsDir: string): Hono {
  const app = new Hono();

  async function serveArtifact(c: Context, jobId: string, relFile: string) {
    const job = await db.select().from(exportJobs).where(eq(exportJobs.id, jobId)).get();
    if (!job) return c.json({ error: "export job not found" }, 404);
    // Defense in depth: the file must stay inside this job's directory.
    // Use path.relative (not a "/" prefix check) so the guard works on
    // Windows too, where resolve() returns backslash-separated paths.
    const jobDir = resolve(exportsDir, jobId);
    const filePath = resolve(jobDir, relFile);
    const rel = relative(jobDir, filePath);
    if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
      return c.json({ error: "artifact not found" }, 404);
    }
    const f = Bun.file(filePath);
    if (!(await f.exists())) return c.json({ error: "artifact not found" }, 404);
    return new Response(f, { headers: { "Content-Type": contentTypeFor(filePath) } });
  }

  app.post("/projects/:id/exports", async (c) => {
    const projectId = c.req.param("id");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "invalid JSON body" }, 400);
    }
    const parsed = createExportSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: zodMessage(parsed.error) }, 400);
    const formats = parsed.data.formats;
    const projectRow = await db.select().from(projects).where(eq(projects.id, projectId)).get();
    if (!projectRow) return c.json({ error: "project not found" }, 404);
    const project = parseProject(projectRow);

    const jobId = crypto.randomUUID();
    const now = Date.now();
    await db.insert(exportJobs).values({
      id: jobId,
      recipeId: projectId,
      formats: JSON.stringify(formats),
      status: "running",
      artifacts: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    });

    const jobDir = join(exportsDir, jobId);
    try {
      const recipe: FontRecipe = { ...project, exportFormats: formats };
      const artifacts = await runCompile({ recipe, formats, outDir: jobDir });
      await db
        .update(exportJobs)
        .set({ status: "succeeded", artifacts: JSON.stringify(artifacts), updatedAt: Date.now() })
        .where(eq(exportJobs.id, jobId));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await db
        .update(exportJobs)
        .set({ status: "failed", error: message.slice(0, 2000), updatedAt: Date.now() })
        .where(eq(exportJobs.id, jobId));
      await rm(jobDir, { recursive: true, force: true }).catch(() => {});
    }

    const jobRow = await db.select().from(exportJobs).where(eq(exportJobs.id, jobId)).get();
    if (!jobRow) return c.json({ error: "export job not found" }, 500);
    return c.json(parseExportJob(jobRow));
  });

  app.get("/projects/:id/exports", async (c) => {
    const projectId = c.req.param("id");
    const projectRow = await db.select().from(projects).where(eq(projects.id, projectId)).get();
    if (!projectRow) return c.json({ error: "project not found" }, 404);
    const rows = await db
      .select()
      .from(exportJobs)
      .where(eq(exportJobs.recipeId, projectId))
      .orderBy(desc(exportJobs.createdAt), desc(exportJobs.id));
    return c.json(rows.map(parseExportJob));
  });

  app.get("/exports/:id", async (c) => {
    const row = await db.select().from(exportJobs).where(eq(exportJobs.id, c.req.param("id"))).get();
    if (!row) return c.json({ error: "export job not found" }, 404);
    return c.json(parseExportJob(row));
  });

  app.get("/exports/:id/artifacts/:file", async (c) => {
    return serveArtifact(c, c.req.param("id"), c.req.param("file"));
  });

  app.get("/exports/:id/artifacts/png/:file", async (c) => {
    return serveArtifact(c, c.req.param("id"), `png/${c.req.param("file")}`);
  });

  return app;
}
