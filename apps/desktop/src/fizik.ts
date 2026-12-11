import fs from "node:fs";
import path from "node:path";
import { app, ipcMain, shell, type BrowserWindow } from "electron";
import { resolveSafeChildPath } from "./security.js";

interface FizikSeedBundle {
  index: Record<string, unknown>;
  topics: Record<string, Record<string, unknown>>;
  animations?: Record<string, string>;
}

let watcher: fs.FSWatcher | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

export function getFizikRootDir(): string {
  const ecoRoot = path.join(app.getPath("documents"), "MalikEcosystem");
  const root = path.join(ecoRoot, "hubs", "fizik");
  const legacyRoot = path.join(ecoRoot, "fizik");
  try {
    if (fs.existsSync(legacyRoot)) {
      fs.mkdirSync(root, { recursive: true });
      for (const entry of fs.readdirSync(legacyRoot)) {
        const src = path.join(legacyRoot, entry);
        const dest = path.join(root, entry);
        if (!fs.existsSync(dest)) {
          fs.renameSync(src, dest);
        }
      }
      if (fs.readdirSync(legacyRoot).length === 0) {
        fs.rmdirSync(legacyRoot);
      }
    }
  } catch {
    // ignore migration error
  }
  fs.mkdirSync(path.join(root, "topics"), { recursive: true });
  fs.mkdirSync(path.join(root, "animations"), { recursive: true });
  fs.mkdirSync(path.join(root, "media"), { recursive: true });
  return root;
}

function safeResolve(baseDir: string, fileName: string): string | null {
  return resolveSafeChildPath(baseDir, fileName);
}

function writeFileAtomic(target: string, content: string): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, target);
}

function mimeFromExt(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".gif") return "image/gif";
  return "application/octet-stream";
}

function ensureWatcher(getMainWindow: () => BrowserWindow | null): void {
  if (watcher) return;
  const root = getFizikRootDir();
  try {
    watcher = fs.watch(root, { recursive: true }, (_eventType, filename) => {
      const name = filename ? String(filename) : "";
      if (name.endsWith(".tmp") || name.endsWith(".db") || name.endsWith(".bak")) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send("fizik:changed", {
            timestamp: Date.now(),
            file: filename ? String(filename) : ""
          });
        }
      }, 160);
    });
  } catch {
    // ignore watcher failures on unsupported filesystems
  }
}

export function stopFizikWatcher(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (watcher) {
    try {
      watcher.close();
    } catch {
      // ignore
    }
    watcher = null;
  }
}

export function registerFizikIpc(getMainWindow: () => BrowserWindow | null): void {
  ensureWatcher(getMainWindow);

  ipcMain.handle("fizik:loadWorkspace", (_event, seedBundle?: FizikSeedBundle) => {
    const root = getFizikRootDir();
    const indexPath = path.join(root, "index.json");
    const topicsDir = path.join(root, "topics");
    const animDir = path.join(root, "animations");

    // Seed starter PHYS121 demo workspace on very first run
    if (!fs.existsSync(indexPath) && seedBundle?.index) {
      try {
        writeFileAtomic(indexPath, JSON.stringify(seedBundle.index, null, 2));
        for (const [id, topicData] of Object.entries(seedBundle.topics || {})) {
          const tPath = safeResolve(topicsDir, `${id}.json`);
          if (tPath) writeFileAtomic(tPath, JSON.stringify(topicData, null, 2));
        }
        for (const [fileName, html] of Object.entries(seedBundle.animations || {})) {
          const aPath = safeResolve(animDir, fileName);
          if (aPath) writeFileAtomic(aPath, html);
        }
      } catch {
        // fall through
      }
    }

    let index: Record<string, unknown> | null = null;
    try {
      if (fs.existsSync(indexPath)) {
        index = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Record<string, unknown>;
      }
    } catch {
      index = null;
    }

    const topics: Record<string, Record<string, unknown>> = {};
    try {
      for (const file of fs.readdirSync(topicsDir)) {
        if (!file.endsWith(".json")) continue;
        try {
          const parsed = JSON.parse(
            fs.readFileSync(path.join(topicsDir, file), "utf8")
          ) as Record<string, unknown>;
          const id = typeof parsed.id === "string" ? parsed.id : file.replace(/\.json$/i, "");
          topics[id] = parsed;
        } catch {
          // skip malformed individual topic file
        }
      }
    } catch {
      // ignore
    }

    return {
      ok: Boolean(index),
      rootDir: root,
      index: index ?? seedBundle?.index ?? null,
      topics: Object.keys(topics).length > 0 ? topics : seedBundle?.topics ?? {}
    };
  });

  ipcMain.handle("fizik:readAnimation", (_event, fileName: string) => {
    const animDir = path.join(getFizikRootDir(), "animations");
    const target = safeResolve(animDir, fileName);
    if (!target || !fs.existsSync(target)) {
      return { ok: false, error: "Animasyon dosyası bulunamadı." };
    }
    try {
      return { ok: true, html: fs.readFileSync(target, "utf8") };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Animasyon okunamadı." };
    }
  });

  ipcMain.handle("fizik:readMedia", (_event, fileName: string) => {
    const mediaDir = path.join(getFizikRootDir(), "media");
    const target = safeResolve(mediaDir, fileName);
    if (!target || !fs.existsSync(target)) {
      return { ok: false, error: "Görsel bulunamadı." };
    }
    try {
      const buf = fs.readFileSync(target);
      const mime = mimeFromExt(fileName);
      return { ok: true, dataUrl: `data:${mime};base64,${buf.toString("base64")}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Görsel okunamadı." };
    }
  });

  ipcMain.handle("fizik:openFolder", async () => {
    const root = getFizikRootDir();
    return shell.openPath(root);
  });
}
