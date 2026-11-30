import { Hono } from "hono";
import { cors } from "hono/cors";
import { resolve } from "node:path";
import { db as defaultDb, type Db } from "./db";
import { createProjectsRoutes } from "./routes/projects";
import { createExportsRoutes } from "./routes/exports";
import { createUploadsRoutes } from "./routes/uploads";

/**
 * App factory — tests pass an in-memory DB via createApp(openDb(":memory:")).
 * The default app (below) uses the file DB.
 */
export function createApp(db: Db, opts: { exportsDir?: string } = {}): Hono {
  const exportsDir = opts.exportsDir ?? resolve(import.meta.dir, "../data/exports");
  const app = new Hono();
  app.use("*", cors({ origin: "http://localhost:5173" }));
  app.get("/health", (c) => c.json({ status: "ok", service: "vect3d-font-studio-api" }));
  app.route("/projects", createProjectsRoutes(db));
  app.route("/", createExportsRoutes(db, exportsDir));
  app.route("/uploads", createUploadsRoutes(db));
  app.notFound((c) => c.json({ error: "not found" }, 404));
  return app;
}

/**
 * Named export (not default): Bun auto-serves a file's default export when
 * it looks like a server (an object with fetch) — a Hono app qualifies, so
 * a default export here would double-bind the port under `bun run`.
 */
export const app = createApp(defaultDb);

// Run directly with `bun run src/index.ts`.
if (import.meta.main) {
  const port = Number(process.env.PORT ?? 3001);
  Bun.serve({ port, fetch: app.fetch });
  console.log(`vect3d api listening on http://localhost:${port}`);
}
