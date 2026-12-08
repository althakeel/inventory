import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createSeed } from "@/lib/seed";
import type { State } from "@/lib/types";

/**
 * Local SQLite database (Node's built-in `node:sqlite`, no native install needed).
 *
 * Layout:
 *  - one table per collection (products, sales_orders, escalations, ...)
 *  - each row: `seq` (keeps list order), `id` (primary key), `data` (JSON of the record)
 *  - `settings` table holds the single settings row
 *
 * Every save replaces the whole state inside one transaction, so a failed write
 * never leaves a half-updated database.
 */

type Db = Omit<State, "session">;
type Collection = Exclude<keyof Db, "settings">;

const SCHEMA_VERSION = 5;
const LEGACY_JSON_VERSION = 4;

/** Local `data/` when the process can write there; otherwise the OS temp dir (serverless hosts). */
function resolveDataDir(): string {
  const candidates = [path.join(process.cwd(), "data"), path.join(os.tmpdir(), "store1920")];
  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, ".write-probe");
      writeFileSync(probe, "1");
      unlinkSync(probe);
      return dir;
    } catch {
      // Read-only deployment filesystem — try the next location.
    }
  }
  throw new Error("No writable directory for the inventory database.");
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, "store1920.db");
const LEGACY_JSON_PATH = path.join(process.cwd(), "data", "store1920.json");

const TABLES: Record<Collection, string> = {
  users: "users",
  designations: "designations",
  workflowSteps: "workflow_steps",
  escalations: "escalations",
  suppliers: "suppliers",
  quotations: "quotations",
  products: "products",
  movements: "movements",
  salesOrders: "sales_orders",
  requests: "purchase_requests",
  orders: "purchase_orders",
  receipts: "receipts",
  notifications: "notifications",
  activity: "activity",
};

const COLLECTIONS = Object.keys(TABLES) as Collection[];

// Survive Next.js dev hot-reloads and share one connection + one write queue
// across every route bundle in the same server process.
const globalForDb = globalThis as unknown as {
  __store1920Sqlite?: DatabaseSync;
  __store1920Queue?: Promise<unknown>;
  __store1920Cache?: { mtimeMs: number; db: Db };
};

function ensureSchema(conn: DatabaseSync) {
  for (const table of Object.values(TABLES)) {
    conn.exec(`
      CREATE TABLE IF NOT EXISTS ${table} (
        seq  INTEGER NOT NULL,
        id   TEXT PRIMARY KEY,
        data TEXT NOT NULL
      )
    `);
    conn.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_seq ON ${table} (seq)`);
  }
  conn.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id   INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL
    )
  `);
  conn.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

function connection(): DatabaseSync {
  if (globalForDb.__store1920Sqlite) return globalForDb.__store1920Sqlite;
  mkdirSync(DATA_DIR, { recursive: true });
  const conn = new DatabaseSync(DB_PATH);
  conn.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;");
  ensureSchema(conn);
  globalForDb.__store1920Sqlite = conn;
  return conn;
}

function stripSession(state: State): Db {
  const { session: _ignored, ...rest } = state;
  void _ignored;
  return rest;
}

function loadFromTables(conn: DatabaseSync): Db | null {
  const settingsRow = conn.prepare("SELECT data FROM settings WHERE id = 1").get() as
    | { data: string }
    | undefined;
  if (!settingsRow) return null;

  const db = { settings: JSON.parse(settingsRow.data) } as Db;
  for (const collection of COLLECTIONS) {
    const rows = conn
      .prepare(`SELECT data FROM ${TABLES[collection]} ORDER BY seq`)
      .all() as { data: string }[];
    (db as unknown as Record<string, unknown>)[collection] = rows.map((row) => JSON.parse(row.data));
  }
  return db;
}

function saveToTables(conn: DatabaseSync, db: Db) {
  conn.exec("BEGIN IMMEDIATE");
  try {
    for (const collection of COLLECTIONS) {
      const table = TABLES[collection];
      const items = db[collection] as unknown as { id: string }[];
      conn.exec(`DELETE FROM ${table}`);
      const insert = conn.prepare(`INSERT INTO ${table} (seq, id, data) VALUES (?, ?, ?)`);
      items.forEach((item, seq) => {
        insert.run(seq, item.id, JSON.stringify(item));
      });
    }
    conn
      .prepare("INSERT OR REPLACE INTO settings (id, data) VALUES (1, ?)")
      .run(JSON.stringify(db.settings));
    conn.exec("COMMIT");
  } catch (error) {
    conn.exec("ROLLBACK");
    throw error;
  }
}

/** One-time import of the old JSON file, so existing demo data is kept. */
function readLegacyJson(): Db | null {
  try {
    if (!existsSync(LEGACY_JSON_PATH)) return null;
    const parsed = JSON.parse(readFileSync(LEGACY_JSON_PATH, "utf8")) as {
      version?: number;
      state?: Db;
    };
    if (parsed.version === LEGACY_JSON_VERSION && parsed.state && Array.isArray(parsed.state.products)) {
      return parsed.state;
    }
  } catch {
    // Unreadable legacy file — fall through to a clean seed.
  }
  return null;
}

function dbMtimeMs(): number {
  try {
    const dbTime = statSync(DB_PATH).mtimeMs;
    const walPath = `${DB_PATH}-wal`;
    const walTime = existsSync(walPath) ? statSync(walPath).mtimeMs : 0;
    return Math.max(dbTime, walTime);
  } catch {
    return 0;
  }
}

function loadState(): Db {
  const mtimeMs = dbMtimeMs();
  if (globalForDb.__store1920Cache && globalForDb.__store1920Cache.mtimeMs === mtimeMs && mtimeMs > 0) {
    return globalForDb.__store1920Cache.db;
  }

  const conn = connection();
  const existing = loadFromTables(conn);
  if (existing) {
    globalForDb.__store1920Cache = { mtimeMs: dbMtimeMs(), db: existing };
    return existing;
  }

  const initial = readLegacyJson() ?? stripSession(createSeed());
  saveToTables(conn, initial);
  globalForDb.__store1920Cache = { mtimeMs: dbMtimeMs(), db: initial };
  return initial;
}

function saveState(db: Db) {
  saveToTables(connection(), db);
  globalForDb.__store1920Cache = { mtimeMs: dbMtimeMs(), db };
}

function queue(): Promise<unknown> {
  if (!globalForDb.__store1920Queue) globalForDb.__store1920Queue = Promise.resolve();
  return globalForDb.__store1920Queue;
}

export async function readDb(): Promise<Db> {
  return loadState();
}

export function withDbLock<T>(
  fn: (db: Db) => Promise<{ db?: Db; result: T }> | { db?: Db; result: T },
): Promise<T> {
  const run = queue().then(async () => {
    const current = loadState();
    const outcome = await fn(current);
    if (outcome.db) {
      saveState(outcome.db);
    }
    return outcome.result;
  });
  globalForDb.__store1920Queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function resetDb(): Promise<Db> {
  return withDbLock(() => {
    const seeded = stripSession(createSeed());
    return { db: seeded, result: seeded };
  });
}
