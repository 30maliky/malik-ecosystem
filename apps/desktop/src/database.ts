import fs from "node:fs";
import path from "node:path";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import { app, dialog, ipcMain, type BrowserWindow } from "electron";
import { sanitizeHubId } from "./security.js";

interface EcosystemDbConfig {
  backupDir?: string;
  lastBackupAt?: string;
}

let SQLRuntime: SqlJsStatic | null = null;
let ecosystemDb: Database | null = null;
let dbFilePath = "";
const hubDbs = new Map<string, Database>();

function getConfigPath(): string {
  return path.join(app.getPath("userData"), "ecosystem-config.json");
}

function readConfig(): EcosystemDbConfig {
  try {
    return JSON.parse(fs.readFileSync(getConfigPath(), "utf8")) as EcosystemDbConfig;
  } catch {
    return {};
  }
}

function writeConfig(next: EcosystemDbConfig): void {
  const cfgPath = getConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify(next, null, 2), "utf8");
}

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
  const tempPath = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, buf);
  fs.renameSync(tempPath, target);
}

function flushDatabase(targetDb: Database, targetPath: string): void {
  const data = targetDb.export();
  writeBufferAtomic(targetPath, Buffer.from(data));
}

function flushEcosystemDb(): void {
  if (!ecosystemDb) return;
  flushDatabase(ecosystemDb, getDatabasePath());
}

function ensureHubDb(appId: string): Database | null {
  if (!SQLRuntime) return null;
  const safeId = sanitizeAppId(appId);
  const cached = hubDbs.get(safeId);
  if (cached) return cached;

  const target = getHubDbPath(safeId);
  let instance: Database;
  if (fs.existsSync(target)) {
    instance = new SQLRuntime.Database(fs.readFileSync(target));
  } else {
    instance = new SQLRuntime.Database();
  }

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
  const instance = hubDbs.get(safeId);
  if (!instance) return;
  flushDatabase(instance, getHubDbPath(safeId));
}

/**
 * Initializes the modular SQLite database architecture:
 * - `Documents/MalikEcosystem/malik.db`: Ecosystem-level preferences (theme, shortcuts, sidebar, zoom)
 * - `Documents/MalikEcosystem/hubs/<appId>.db`: Dedicated isolated SQLite database per Hub (farsca.db, fizik.db, ...)
 * Automatically migrates any legacy `app_data` rows from `malik.db` into their per-Hub databases on first run.
 */
export async function initDatabase(): Promise<void> {
  if (ecosystemDb) return;

  const wasmPath = require.resolve("sql.js/dist/sql-wasm.wasm");
  SQLRuntime = await initSqlJs({
    locateFile: () => wasmPath
  });

  const target = getDatabasePath();
  if (fs.existsSync(target)) {
    ecosystemDb = new SQLRuntime.Database(fs.readFileSync(target));
  } else {
    ecosystemDb = new SQLRuntime.Database();
  }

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
  ecosystemDb.run(
    `INSERT INTO preferences (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    [key, JSON.stringify(value), now]
  );
  flushEcosystemDb();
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
  hdb.run(
    `INSERT INTO hub_data (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    [key, JSON.stringify(value), now]
  );
  flushHubDb(appId);
}

function deleteAppData(appId: string, key: string): void {
  const hdb = ensureHubDb(appId);
  if (!hdb) return;
  hdb.run("DELETE FROM hub_data WHERE key = ?", [key]);
  flushHubDb(appId);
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

function listHubDatabases(): Array<{ appId: string; dbPath: string; sizeBytes: number }> {
  const dir = getHubsDbDir();
  const list: Array<{ appId: string; dbPath: string; sizeBytes: number }> = [];
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const appId = sanitizeAppId(entry.name);
      const dbFile = path.join(dir, entry.name, `${appId}.db`);
      if (!fs.existsSync(dbFile)) continue;
      const stat = fs.statSync(dbFile);
      list.push({
        appId,
        dbPath: dbFile,
        sizeBytes: stat.size
      });
    }
  } catch {
    // ignore
  }
  return list.sort((a, b) => a.appId.localeCompare(b.appId));
}

function detectGoogleDrivePaths(): {
  found: boolean;
  rootPath: string | null;
  suggestedBackupDir: string | null;
} {
  const home = app.getPath("home");
  const candidates = [
    "G:\\Drive'ım",
    "G:\\My Drive",
    "H:\\Drive'ım",
    "H:\\My Drive",
    "D:\\Google Drive",
    path.join(home, "Google Drive"),
    path.join(home, "My Drive")
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        return {
          found: true,
          rootPath: candidate,
          suggestedBackupDir: path.join(candidate, "MalikEcosystemBackups")
        };
      }
    } catch {
      // ignore inaccessible drives
    }
  }

  return { found: false, rootPath: null, suggestedBackupDir: null };
}

function getDatabaseInfo() {
  const target = getDatabasePath();
  const cfg = readConfig();
  const sizeBytes = fs.existsSync(target) ? fs.statSync(target).size : 0;
  return {
    dbPath: target,
    sizeBytes,
    backupDir: cfg.backupDir ?? null,
    lastBackupAt: cfg.lastBackupAt ?? null,
    hubDbs: listHubDatabases()
  };
}

function copyDirRecursive(src: string, dest: string, skipDirs = new Set(["audio-cache", "tmp"])): void {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory() && skipDirs.has(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d, skipDirs);
    } else if (!entry.name.endsWith(".tmp") && !entry.name.endsWith(".bak")) {
      fs.copyFileSync(s, d);
    }
  }
}

function createBackupInDir(backupDir: string): { ok: boolean; filePath?: string; error?: string } {
  if (!ecosystemDb) return { ok: false, error: "Veritabanı henüz başlatılmadı." };
  try {
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const snapshotDir = path.join(backupDir, `malik-backup-${stamp}`);
    fs.mkdirSync(snapshotDir, { recursive: true });

    // Flush all open Hub DBs to disk before snapshotting
    for (const appId of hubDbs.keys()) {
      flushHubDb(appId);
    }

    // 1. Ecosystem DB (malik.db)
    writeBufferAtomic(path.join(snapshotDir, "malik.db"), Buffer.from(ecosystemDb.export()));

    // 2. All self-contained Hub folders (hubs/<hub>/: DB + live topics/curriculum/animations/media; skips audio-cache)
    copyDirRecursive(getHubsDbDir(), path.join(snapshotDir, "hubs"));

    const cfg = readConfig();
    writeConfig({ ...cfg, backupDir, lastBackupAt: new Date().toISOString() });
    return { ok: true, filePath: snapshotDir };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Yedekleme başarısız." };
  }
}

export function registerDatabaseIpc(getMainWindow: () => BrowserWindow | null): void {
  // Ecosystem preferences (`malik.db`)
  ipcMain.handle("db:getPref", (_event, key: string) => getPreference(key));
  ipcMain.handle("db:setPref", (_event, key: string, value: unknown) => {
    setPreference(key, value);
    return { ok: true };
  });

  // Per-Hub isolated SQLite databases (`hubs/<appId>.db`)
  ipcMain.handle("storage:read", (_event, appId: string, key: string) => readAppData(appId, key));
  ipcMain.handle("storage:write", (_event, appId: string, key: string, data: unknown) => {
    writeAppData(appId, key, data);
    return { ok: true };
  });
  ipcMain.handle("storage:delete", (_event, appId: string, key: string) => {
    deleteAppData(appId, key);
    return { ok: true };
  });
  ipcMain.handle("storage:list", (_event, appId: string) => listAppData(appId));

  // Database info & Google Drive / local backup management
  ipcMain.handle("db:info", () => getDatabaseInfo());

  ipcMain.handle("db:pickBackupDir", async () => {
    const win = getMainWindow();
    const cfg = readConfig();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: "Yedekleme Klasörünü Seç (ör. Google Drive klasörün)",
      defaultPath: cfg.backupDir || getEcosystemRootDir(),
      properties: ["openDirectory", "createDirectory"]
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { changed: false, path: cfg.backupDir ?? null };
    }
    const chosen = res.filePaths[0]!;
    writeConfig({ ...cfg, backupDir: chosen });
    return { changed: true, path: chosen };
  });

  ipcMain.handle("db:backupNow", async () => {
    const cfg = readConfig();
    let targetDir = cfg.backupDir;
    if (!targetDir) {
      const win = getMainWindow();
      const res = await dialog.showOpenDialog(win ?? undefined!, {
        title: "Yedekleme Klasörünü Seç (ör. Google Drive klasörün)",
        defaultPath: getEcosystemRootDir(),
        properties: ["openDirectory", "createDirectory"]
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { ok: false, error: "Yedekleme iptal edildi." };
      }
      targetDir = res.filePaths[0]!;
    }
    return createBackupInDir(targetDir);
  });

  ipcMain.handle("db:detectGoogleDrive", () => detectGoogleDrivePaths());

  ipcMain.handle("db:connectGoogleDrive", () => {
    const detected = detectGoogleDrivePaths();
    if (!detected.found || !detected.suggestedBackupDir) {
      return { ok: false, error: "Bilgisayarda Google Drive klasörü bulunamadı." };
    }
    return createBackupInDir(detected.suggestedBackupDir);
  });

  ipcMain.handle("db:restoreBackup", async () => {
    const win = getMainWindow();
    const cfg = readConfig();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: "Geri Yüklenecek Veritabanı Yedeğini Seç (.db)",
      defaultPath: cfg.backupDir || getEcosystemRootDir(),
      filters: [{ name: "SQLite Veritabanı", extensions: ["db", "sqlite"] }],
      properties: ["openFile"]
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const chosen = res.filePaths[0]!;
    try {
      const buf = fs.readFileSync(chosen);
      const header = buf.subarray(0, 16).toString("utf8");
      if (!header.startsWith("SQLite format 3")) {
        return { ok: false, error: "Seçilen dosya geçerli bir SQLite 3 veritabanı değil." };
      }

      if (!SQLRuntime) {
        const wasmPath = require.resolve("sql.js/dist/sql-wasm.wasm");
        SQLRuntime = await initSqlJs({ locateFile: () => wasmPath });
      }
      const nextDb = new SQLRuntime.Database(buf);

      const checkStmt = nextDb.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('preferences', 'app_data', 'hub_data')"
      );
      const foundTables: string[] = [];
      try {
        while (checkStmt.step()) {
          const row = checkStmt.getAsObject() as { name?: string };
          if (row.name) foundTables.push(row.name);
        }
      } finally {
        checkStmt.free();
      }

      if (foundTables.length === 0) {
        nextDb.close();
        return {
          ok: false,
          error: "Seçilen .db dosyası geçerli bir Malik Ecosystem yedeği değil."
        };
      }

      // If it's a single Hub DB (`hub_data`), restore it into `hubs/<name>.db`
      if (foundTables.includes("hub_data") && !foundTables.includes("preferences")) {
        const hubId = sanitizeAppId(path.basename(chosen, path.extname(chosen)));
        const targetHub = getHubDbPath(hubId);
        if (fs.existsSync(targetHub)) {
          fs.copyFileSync(targetHub, `${targetHub}.before-restore.bak`);
        }
        writeBufferAtomic(targetHub, Buffer.from(nextDb.export()));
        const old = hubDbs.get(hubId);
        if (old) {
          try {
            old.close();
          } catch {
            // ignore
          }
        }
        hubDbs.set(hubId, nextDb);
        return { ok: true, filePath: chosen };
      }

      // Otherwise restore Ecosystem DB (`malik.db`)
      nextDb.run(`
        CREATE TABLE IF NOT EXISTS preferences (
          key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      const target = getDatabasePath();
      if (fs.existsSync(target)) {
        fs.copyFileSync(target, `${target}.before-restore.bak`);
      }
      writeBufferAtomic(target, Buffer.from(nextDb.export()));
      if (ecosystemDb) {
        try {
          ecosystemDb.close();
        } catch {
          // ignore
        }
      }
      ecosystemDb = nextDb;
      return { ok: true, filePath: chosen };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Yedek geri yüklenemedi."
      };
    }
  });
}

export function closeDatabase(): void {
  if (!ecosystemDb) return;
  try {
    const autoBackup = getPreference<boolean>("auto-backup-on-close");
    const cfg = readConfig();
    if (autoBackup && cfg.backupDir) {
      createBackupInDir(cfg.backupDir);
    }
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
