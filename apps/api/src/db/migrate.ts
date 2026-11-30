import type { Database } from "bun:sqlite";

/**
 * Idempotent schema creation (CREATE TABLE IF NOT EXISTS). Raw SQL on the
 * underlying bun:sqlite Database — no generated migration files in Phase 5.
 */
export function migrate(db: Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mode TEXT NOT NULL,
      grid_style TEXT,
      glyphs TEXT NOT NULL,
      glyph_overrides TEXT NOT NULL,
      two5d TEXT NOT NULL,
      lighting TEXT NOT NULL,
      materials TEXT NOT NULL,
      export_formats TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS exports (
      id TEXT PRIMARY KEY,
      recipe_id TEXT NOT NULL REFERENCES projects(id),
      formats TEXT NOT NULL,
      status TEXT NOT NULL,
      artifacts TEXT,
      error TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS uploads (
      id TEXT PRIMARY KEY,
      file_name TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      glyph_count INTEGER NOT NULL,
      glyphs TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);
}
