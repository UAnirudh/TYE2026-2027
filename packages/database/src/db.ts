import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_SQL, SCHEMA_VERSION } from "./schema";

export type SqlParam = string | number | null | bigint | Uint8Array;

let cached: DatabaseSync | null = null;
let migrateChecked = false;

/** Repo root, discovered by walking up from the process cwd. */
export function repoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    if (
      fs.existsSync(path.join(dir, "apps", "web")) &&
      fs.existsSync(path.join(dir, "packages", "database"))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export function dataDir(): string {
  const configured = process.env.DATABASE_PATH;
  if (configured) {
    const resolved = path.isAbsolute(configured)
      ? configured
      : path.resolve(repoRoot(), configured);
    return path.dirname(resolved);
  }
  return path.join(repoRoot(), "data");
}

export function databaseFile(): string {
  const configured = process.env.DATABASE_PATH;
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(repoRoot(), configured);
  }
  return path.join(repoRoot(), "data", "civiclayer.db");
}

export function getDb(): DatabaseSync {
  if (cached) return cached;
  fs.mkdirSync(dataDir(), { recursive: true });
  const db = new DatabaseSync(databaseFile());
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA synchronous = NORMAL;");
  cached = db;
  if (!migrateChecked) {
    migrateChecked = true;
    migrate(db);
  }
  return db;
}

/**
 * Add a column to an existing table when it is missing.
 *
 * SCHEMA_SQL uses CREATE TABLE IF NOT EXISTS, so a database created by an
 * earlier version never gains new columns from it. Table and column names here
 * are compile-time literals, never request input.
 */
function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (existing.some((entry) => entry.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

/** Columns added after the first release, applied idempotently on every open. */
function applyColumnMigrations(db: DatabaseSync): void {
  ensureColumn(db, "findings", "uncertainty_json", "TEXT");
}

export function migrate(db: DatabaseSync = getDb()): void {
  db.exec(SCHEMA_SQL);
  applyColumnMigrations(db);
  const row = db.prepare("SELECT MAX(version) AS version FROM schema_migrations").get() as
    | { version: number | null }
    | undefined;
  if (!row || !row.version || row.version < SCHEMA_VERSION) {
    db.prepare("INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(
      SCHEMA_VERSION,
      new Date().toISOString(),
    );
  }
}

/** Rows with a plain prototype, safe to spread and serialise. */
export function all<T>(sql: string, params: SqlParam[] = []): T[] {
  const rows = getDb().prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((row) => ({ ...row }) as T);
}

export function one<T>(sql: string, params: SqlParam[] = []): T | null {
  const row = getDb().prepare(sql).get(...params) as Record<string, unknown> | undefined;
  return row ? ({ ...row } as T) : null;
}

export function run(sql: string, params: SqlParam[] = []): { changes: number; lastInsertRowid: number | bigint } {
  const result = getDb().prepare(sql).run(...params);
  return {
    changes: Number(result.changes ?? 0),
    lastInsertRowid: result.lastInsertRowid ?? 0,
  };
}

export function exec(sql: string): void {
  getDb().exec(sql);
}

let txDepth = 0;

/**
 * Synchronous transaction helper. node:sqlite is synchronous, so a callback
 * cannot interleave with another transaction on the same connection.
 */
export function tx<T>(fn: () => T): T {
  const db = getDb();
  if (txDepth > 0) {
    txDepth += 1;
    try {
      return fn();
    } finally {
      txDepth -= 1;
    }
  }
  db.exec("BEGIN IMMEDIATE");
  txDepth = 1;
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* ignore rollback failure */
    }
    throw error;
  } finally {
    txDepth = 0;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function uid(prefix = ""): string {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}_${id}` : id;
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function json(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/** Count helper used by list screens and analytics. */
export function count(sql: string, params: SqlParam[] = []): number {
  const row = one<{ c: number }>(sql, params);
  return row?.c ?? 0;
}

/** Escape a value for use in a LIKE pattern. */
export function likeParam(value: string): string {
  return `%${value.replace(/[%_]/g, (m) => `\\${m}`)}%`;
}

/** Close the connection. Used by tests and seed scripts. */
export function closeDb(): void {
  if (cached) {
    cached.close();
    cached = null;
    migrateChecked = false;
  }
}

/** Test helper: run against a throwaway in-memory database. */
export function useInMemoryDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);
  applyColumnMigrations(db);
  cached = db;
  migrateChecked = true;
  return db;
}

/** Health probe for the platform console. */
export function dbHealth(): { ok: boolean; file: string; sizeBytes: number } {
  try {
    getDb().prepare("SELECT 1 AS ok").get();
    const file = databaseFile();
    const sizeBytes = fs.existsSync(file) ? fs.statSync(file).size : 0;
    return { ok: true, file, sizeBytes };
  } catch {
    return { ok: false, file: databaseFile(), sizeBytes: 0 };
  }
}
