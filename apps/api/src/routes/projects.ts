import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { exportJobs, projects } from "../db/schema";
import type { Db } from "../db";
import { createProjectSchema, updateProjectSchema, zodMessage } from "../validate";
import { parseProject } from "../lib/rows";

/** Projects CRUD (Hono). All errors are JSON {error} with proper codes. */
export function createProjectsRoutes(db: Db): Hono {
  const app = new Hono();

  app.post("/", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "invalid JSON body" }, 400);
    }
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: zodMessage(parsed.error) }, 400);
    const v = parsed.data;
    const now = Date.now();
    const id = crypto.randomUUID();
    const [row] = await db
      .insert(projects)
      .values({
        id,
        name: v.name,
        mode: v.mode,
        gridStyle: v.gridStyle ? JSON.stringify(v.gridStyle) : null,
        glyphs: JSON.stringify(v.glyphs),
        glyphOverrides: JSON.stringify(v.glyphOverrides),
        two5D: JSON.stringify(v.two5D),
        lighting: JSON.stringify(v.lighting),
        materials: JSON.stringify(v.materials),
        exportFormats: JSON.stringify(v.exportFormats),
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return c.json(parseProject(row), 201);
  });

  app.get("/", async (c) => {
    const rows = await db
      .select()
      .from(projects)
      .orderBy(desc(projects.createdAt), desc(projects.id));
    return c.json(rows.map(parseProject));
  });

  app.get("/:id", async (c) => {
    const row = await db.select().from(projects).where(eq(projects.id, c.req.param("id"))).get();
    if (!row) return c.json({ error: "project not found" }, 404);
    return c.json(parseProject(row));
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "invalid JSON body" }, 400);
    }
    const parsed = updateProjectSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: zodMessage(parsed.error) }, 400);
    const existing = await db.select().from(projects).where(eq(projects.id, id)).get();
    if (!existing) return c.json({ error: "project not found" }, 404);
    const v = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (v.name !== undefined) patch.name = v.name;
    if (v.mode !== undefined) patch.mode = v.mode;
    if (v.gridStyle !== undefined)
      patch.gridStyle = v.gridStyle ? JSON.stringify(v.gridStyle) : null;
    if (v.glyphs !== undefined) patch.glyphs = JSON.stringify(v.glyphs);
    if (v.glyphOverrides !== undefined) patch.glyphOverrides = JSON.stringify(v.glyphOverrides);
    if (v.two5D !== undefined) patch.two5D = JSON.stringify(v.two5D);
    if (v.lighting !== undefined) patch.lighting = JSON.stringify(v.lighting);
    if (v.materials !== undefined) patch.materials = JSON.stringify(v.materials);
    if (v.exportFormats !== undefined) patch.exportFormats = JSON.stringify(v.exportFormats);
    const [row] = await db
      .update(projects)
      .set(patch)
      .where(eq(projects.id, id))
      .returning();
    return c.json(parseProject(row));
  });

  app.delete("/:id", async (c) => {
    const id = c.req.param("id");
    const existing = await db.select().from(projects).where(eq(projects.id, id)).get();
    if (!existing) return c.json({ error: "project not found" }, 404);
    await db.delete(exportJobs).where(eq(exportJobs.recipeId, id));
    await db.delete(projects).where(eq(projects.id, id));
    return c.json({ deleted: true, id });
  });

  return app;
}
