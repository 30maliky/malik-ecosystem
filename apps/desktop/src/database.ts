import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import { app, type BrowserWindow, ipcMain } from "electron";
import { sanitizeHubId } from "./security.js";

const FLUSH_DEBOUNCE_MS = 350;

let SQLRuntime: SqlJsStatic | null = null;
let ecosystemDb: Database | null = null;
let dbFilePath = "";
const hubDbs = new Map<string, Database>();
let ecosystemFlushTimer: NodeJS.Timeout | null = null;
const hubFlushTimers = new Map<string, NodeJS.Timeout>();

export function getEcosystemRootDir(): string {
  const dir = path.join(app.getPath("documents"), "MalikEcosystem");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getDatabasePath(): string {
  if (!dbFilePath) {
    dbFilePath = path.join(getEcosystemRootDir(), "malik.db");
  }
  return dbFilePath;
}

export function getHubsDbDir(): string {
  const dir = path.join(getEcosystemRootDir(), "hubs");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sanitizeAppId(appId: string): string {
  return sanitizeHubId(appId);
}

export function getHubDir(appId: string, ensureExists = true): string {
  const dir = path.join(getHubsDbDir(), sanitizeAppId(appId));
  if (ensureExists) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getHubDbPath(appId: string): string {
  const safeId = sanitizeAppId(appId);
  return path.join(getHubDir(safeId, false), `${safeId}.db`);
}

function migrateLegacyFlatHubDbs(): void {
  const hubsRoot = getHubsDbDir();
  try {
    for (const entry of fs.readdirSync(hubsRoot, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".db")) continue;
      const appId = sanitizeAppId(entry.name.replace(/\.db$/i, ""));
      const oldPath = path.join(hubsRoot, entry.name);
      const newPath = path.join(getHubDir(appId), `${appId}.db`);
      if (!fs.existsSync(newPath)) {
        fs.renameSync(oldPath, newPath);
      } else {
        fs.unlinkSync(oldPath);
      }
    }
  } catch {
    // ignore migration errors
  }
}

function writeBufferAtomic(target: string, buf: Buffer): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const suffix = crypto.randomBytes(4).toString("hex");
  const tempPath = `${target}.${process.pid}.${Date.now()}.${suffix}.tmp`;
  fs.writeFileSync(tempPath, buf);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      fs.renameSync(tempPath, target);
      return;
    } catch (err) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== "EPERM" && code !== "EBUSY") break;
    }
  }
  try {
    fs.unlinkSync(tempPath);
  } catch {
    // ignore cleanup error
  }
  throw lastErr;
}

function openDatabaseSafely(runtime: SqlJsStatic, filePath: string): Database {
  if (!fs.existsSync(filePath)) {
    return new runtime.Database();
  }
  try {
    return new runtime.Database(fs.readFileSync(filePath));
  } catch (err) {
    console.error(`[db] Corrupted database detected at ${filePath}; backing up and recreating:`, err);
    try {
      fs.renameSync(filePath, `${filePath}.corrupt.${Date.now()}.bak`);
    } catch {
      // ignore backup failure
    }
    return new runtime.Database();
  }
}

function flushDatabase(targetDb: Database, targetPath: string): void {
  const data = targetDb.export();
  writeBufferAtomic(targetPath, Buffer.from(data));
}

function flushEcosystemDb(): void {
  if (ecosystemFlushTimer) {
    clearTimeout(ecosystemFlushTimer);
    ecosystemFlushTimer = null;
  }
  if (!ecosystemDb) return;
  flushDatabase(ecosystemDb, getDatabasePath());
}

function scheduleEcosystemFlush(): void {
  if (ecosystemFlushTimer) return;
  ecosystemFlushTimer = setTimeout(() => {
    ecosystemFlushTimer = null;
    try {
      flushEcosystemDb();
    } catch {
      // retry on next write or shutdown
    }
  }, FLUSH_DEBOUNCE_MS);
}

function ensureHubDb(appId: string): Database | null {
  if (!SQLRuntime) return null;
  const safeId = sanitizeAppId(appId);
  const cached = hubDbs.get(safeId);
  if (cached) return cached;

  const target = getHubDbPath(safeId);
  const instance = openDatabaseSafely(SQLRuntime, target);

  instance.run(`
    CREATE TABLE IF NOT EXISTS hub_data (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  hubDbs.set(safeId, instance);
  return instance;
}

function flushHubDb(appId: string): void {
  const safeId = sanitizeAppId(appId);
  const timer = hubFlushTimers.get(safeId);
  if (timer) {
    clearTimeout(timer);
    hubFlushTimers.delete(safeId);
  }
  const instance = hubDbs.get(safeId);
  if (!instance) return;
  flushDatabase(instance, getHubDbPath(safeId));
}

function scheduleHubFlush(appId: string): void {
  const safeId = sanitizeAppId(appId);
  if (hubFlushTimers.has(safeId)) return;
  const timer = setTimeout(() => {
    hubFlushTimers.delete(safeId);
    try {
      flushHubDb(safeId);
    } catch {
      // retry on next write or shutdown
    }
  }, FLUSH_DEBOUNCE_MS);
  hubFlushTimers.set(safeId, timer);
}

/**
 * Initializes the modular SQLite database architecture:
 * - `Documents/MalikEcosystem/malik.db`: Ecosystem-level preferences (theme, shortcuts, sidebar, zoom)
 * - `Documents/MalikEcosystem/hubs/<appId>.db`: Dedicated isolated SQLite database per Hub (farsca.db, downloader.db, ...)
 * Automatically migrates any legacy `app_data` rows from `malik.db` into their per-Hub databases on first run.
 */
export async function initDatabase(): Promise<void> {
  if (ecosystemDb) return;

  const wasmPath = require.resolve("sql.js/dist/sql-wasm.wasm");
  SQLRuntime = await initSqlJs({
    locateFile: () => wasmPath
  });

  const target = getDatabasePath();
  ecosystemDb = openDatabaseSafely(SQLRuntime, target);

  ecosystemDb.run(`
    CREATE TABLE IF NOT EXISTS preferences (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  migrateLegacyFlatHubDbs();

  // One-time automatic migration of legacy `app_data` rows into `hubs/<appId>/<appId>.db`
  try {
    const tableCheck = ecosystemDb.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_data'"
    );
    let hasLegacyTable = false;
    try {
      hasLegacyTable = tableCheck.step();
    } finally {
      tableCheck.free();
    }

    if (hasLegacyTable) {
      const stmt = ecosystemDb.prepare("SELECT app_id, key, value_json, updated_at FROM app_data");
      const migratedApps = new Set<string>();
      try {
        while (stmt.step()) {
          const row = stmt.getAsObject() as {
            app_id?: string;
            key?: string;
            value_json?: string;
            updated_at?: string;
          };
          if (!row.app_id || !row.key || typeof row.value_json !== "string") continue;
          const hdb = ensureHubDb(row.app_id);
          if (!hdb) continue;
          hdb.run(
            `INSERT OR IGNORE INTO hub_data (key, value_json, updated_at) VALUES (?, ?, ?)`,
            [row.key, row.value_json, row.updated_at ?? new Date().toISOString()]
          );
          migratedApps.add(row.app_id);
        }
      } finally {
        stmt.free();
      }

      for (const appId of migratedApps) {
        flushHubDb(appId);
      }

      if (migratedApps.size > 0) {
        ecosystemDb.run("DELETE FROM app_data");
      }
    }
  } catch {
    // ignore migration errors and continue safely
  }

  flushEcosystemDb();
}

export function getPreference<T = unknown>(key: string): T | null {
  if (!ecosystemDb) return null;
  const stmt = ecosystemDb.prepare("SELECT value_json FROM preferences WHERE key = ?");
  try {
    stmt.bind([key]);
    if (!stmt.step()) return null;
    const row = stmt.getAsObject() as { value_json?: string };
    return row.value_json ? (JSON.parse(row.value_json) as T) : null;
  } catch {
    return null;
  } finally {
    stmt.free();
  }
}

export function setPreference(key: string, value: unknown): void {
  if (!ecosystemDb) return;
  const now = new Date().toISOString();
  const serialized = JSON.stringify(value === undefined ? null : value);
  ecosystemDb.run(
    `INSERT INTO preferences (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    [key, serialized, now]
  );
  scheduleEcosystemFlush();
}

function readAppData<T = unknown>(appId: string, key: string): T | null {
  const safeId = sanitizeAppId(appId);
  const target = getHubDbPath(safeId);
  if (!hubDbs.has(safeId) && !fs.existsSync(target)) return null;

  const hdb = ensureHubDb(safeId);
  if (!hdb) return null;
  const stmt = hdb.prepare("SELECT value_json FROM hub_data WHERE key = ?");
  try {
    stmt.bind([key]);
    if (!stmt.step()) return null;
    const row = stmt.getAsObject() as { value_json?: string };
    return row.value_json ? (JSON.parse(row.value_json) as T) : null;
  } catch {
    return null;
  } finally {
    stmt.free();
  }
}

function writeAppData(appId: string, key: string, value: unknown): void {
  const hdb = ensureHubDb(appId);
  if (!hdb) return;
  const now = new Date().toISOString();
  const serialized = JSON.stringify(value === undefined ? null : value);
  hdb.run(
    `INSERT INTO hub_data (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    [key, serialized, now]
  );
  scheduleHubFlush(appId);
}

function listAppData(appId: string): Array<{ key: string; updatedAt: string; sizeBytes: number }> {
  const safeId = sanitizeAppId(appId);
  const target = getHubDbPath(safeId);
  if (!hubDbs.has(safeId) && !fs.existsSync(target)) return [];

  const hdb = ensureHubDb(safeId);
  if (!hdb) return [];
  const stmt = hdb.prepare(
    "SELECT key, updated_at, LENGTH(value_json) AS size_bytes FROM hub_data ORDER BY updated_at DESC"
  );
  const results: Array<{ key: string; updatedAt: string; sizeBytes: number }> = [];
  try {
    while (stmt.step()) {
      const row = stmt.getAsObject() as {
        key?: string;
        updated_at?: string;
        size_bytes?: number;
      };
      if (row.key) {
        results.push({
          key: row.key,
          updatedAt: row.updated_at ?? "",
          sizeBytes: Number(row.size_bytes ?? 0)
        });
      }
    }
  } finally {
    stmt.free();
  }
  return results;
}

export function registerDatabaseIpc(getMainWindow?: () => BrowserWindow | null): void {
  // Ecosystem preferences (`malik.db`)
  ipcMain.handle("db:getPref", (_event, key: string) => getPreference(key));
  ipcMain.handle("db:setPref", (_event, key: string, value: unknown) => {
    setPreference(key, value);
    return { ok: true };
  });

  // Per-Hub isolated SQLite local cache (`hubs/<appId>.db`)
  ipcMain.handle("storage:read", (_event, appId: string, key: string) => readAppData(appId, key));
  ipcMain.handle("storage:write", (event, appId: string, key: string, data: unknown) => {
    writeAppData(appId, key, data);
    // If a secondary window (e.g. standalone quick tool mini-window) wrote to SQLite,
    // notify mainWindow so it refreshes state and pushes the change to Firestore cloudSync.
    const mainWin = getMainWindow?.() ?? null;
    if (mainWin && !mainWin.isDestroyed() && event.sender.id !== mainWin.webContents.id) {
      mainWin.webContents.send("storage:external-write", { appId, key });
    }
    return { ok: true };
  });
  ipcMain.handle("storage:list", (_event, appId: string) => listAppData(appId));
}

export function closeDatabase(): void {
  if (!ecosystemDb) return;
  try {
    flushEcosystemDb();
    ecosystemDb.close();
    for (const [appId, hdb] of hubDbs.entries()) {
      flushHubDb(appId);
      hdb.close();
    }
    hubDbs.clear();
  } catch {
    // ignore on shutdown
  }
  ecosystemDb = null;
}
