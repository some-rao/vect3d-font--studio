import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { uploads } from "../db/schema";
import type { Db } from "../db";
import { MAX_FONT_BYTES, parseUploadedFont } from "@vect3d/geometry-engine";
import { parseUpload } from "../lib/rows";

/** Font uploads: multipart file → parsed GlyphPaths (magic + size checks reused). */
export function createUploadsRoutes(db: Db): Hono {
  const app = new Hono();

  app.post("/", async (c) => {
    let form: FormData;
    try {
      form = await c.req.formData();
    } catch {
      return c.json({ error: "expected multipart form data" }, 400);
    }
    const file = form.get("file");
    if (!(file instanceof File)) {
      return c.json({ error: 'multipart field "file" is required' }, 400);
    }
    if (!/\.ttf$/i.test(file.name) && !/\.otf$/i.test(file.name)) {
      return c.json({ error: "only .ttf and .otf files are accepted" }, 400);
    }
    if (file.size > MAX_FONT_BYTES) {
      return c.json({ error: `Font exceeds the 5MB limit (${file.size} bytes)` }, 400);
    }
    let glyphs;
    try {
      glyphs = parseUploadedFont(await file.arrayBuffer());
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "could not parse this font" },
        400,
      );
    }
    const id = crypto.randomUUID();
    const [row] = await db
      .insert(uploads)
      .values({
        id,
        fileName: file.name,
        sizeBytes: file.size,
        glyphCount: glyphs.length,
        glyphs: JSON.stringify(glyphs),
        createdAt: Date.now(),
      })
      .returning();
    return c.json(parseUpload(row), 201);
  });

  app.get("/", async (c) => {
    const rows = await db
      .select()
      .from(uploads)
      .orderBy(desc(uploads.createdAt), desc(uploads.id));
    return c.json(rows.map(parseUpload));
  });

  app.get("/:id", async (c) => {
    const row = await db.select().from(uploads).where(eq(uploads.id, c.req.param("id"))).get();
    if (!row) return c.json({ error: "upload not found" }, 404);
    return c.json(parseUpload(row));
  });

  return app;
}
