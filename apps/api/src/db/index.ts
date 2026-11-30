import { Database } from "bun:sqlite";
import { drizzle, type BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { migrate } from "./migrate";

export type Db = BunSQLiteDatabase;

/** Default DB file: VECT3D_DB or apps/api/data/vect3d.db (gitignored). */
export function resolveDbPath(envPath?: string): string {
  if (envPath) return resolve(envPath);
  return resolve(import.meta.dir, "../../data/vect3d.db");
}

export function openDb(path: string): Db {
  if (path !== ":memory:") {
    const dir = dirname(path);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  }
  const sqlite = new Database(path);
  migrate(sqlite);
  // Jobs left "running" by a previous server process will never finish —
  // mark them failed so clients get a definitive answer.
  sqlite.exec(
    `UPDATE exports SET status = 'failed', error = 'interrupted by server restart', updated_at = ${Date.now()} WHERE status = 'running'`,
  );
  return drizzle(sqlite);
}

/** The file-backed DB used by the default app. */
export const db: Db = openDb(resolveDbPath(process.env.VECT3D_DB));
