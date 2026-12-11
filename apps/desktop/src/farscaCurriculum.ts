import fs from "node:fs";
import path from "node:path";
import { app, ipcMain, type BrowserWindow } from "electron";

let farscaWatcher: fs.FSWatcher | null = null;
let farscaDebounce: ReturnType<typeof setTimeout> | null = null;

export function getFarscaCurriculumPath(): string {
  const ecoRoot = path.join(app.getPath("documents"), "MalikEcosystem");
  const hubDir = path.join(ecoRoot, "hubs", "farsca");
  fs.mkdirSync(hubDir, { recursive: true });
  const nextPath = path.join(hubDir, "curriculum.json");
  const legacyPath = path.join(ecoRoot, "farsca-curriculum.json");
  try {
    if (fs.existsSync(legacyPath) && !fs.existsSync(nextPath)) {
      fs.renameSync(legacyPath, nextPath);
    }
  } catch {
    // ignore migration error
  }
  return nextPath;
}

function isValidCurriculum(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return Array.isArray(obj.lessons) && Array.isArray(obj.words) && Array.isArray(obj.letters);
}

function ensureFarscaWatcher(getMainWindow: () => BrowserWindow | null): void {
  if (farscaWatcher) return;
  const dir = path.dirname(getFarscaCurriculumPath());
  try {
    farscaWatcher = fs.watch(dir, (_eventType, filename) => {
      if (!filename || String(filename).toLowerCase() !== "curriculum.json") return;
      if (farscaDebounce) clearTimeout(farscaDebounce);
      farscaDebounce = setTimeout(() => {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send("farsca:curriculumChanged", { timestamp: Date.now() });
        }
      }, 160);
    });
  } catch {
    // ignore watcher errors
  }
}

export function stopFarscaCurriculumWatcher(): void {
  if (farscaDebounce) {
    clearTimeout(farscaDebounce);
    farscaDebounce = null;
  }
  if (farscaWatcher) {
    try {
      farscaWatcher.close();
    } catch {
      // ignore
    }
    farscaWatcher = null;
  }
}

export function registerFarscaCurriculumIpc(getMainWindow: () => BrowserWindow | null): void {
  ensureFarscaWatcher(getMainWindow);

  ipcMain.handle(
    "farsca:loadCurriculum",
    (_event, fallbackData: unknown): { ok: boolean; data?: unknown; path: string; source: "external" | "seeded" | "fallback" } => {
      const target = getFarscaCurriculumPath();

      try {
        if (fs.existsSync(target)) {
          const raw = fs.readFileSync(target, "utf8");
          const parsed: unknown = JSON.parse(raw);
          if (isValidCurriculum(parsed)) {
            return { ok: true, data: parsed, path: target, source: "external" };
          }
        }
      } catch {
        // Fall through to seed/fallback if file is malformed
      }

      if (isValidCurriculum(fallbackData)) {
        try {
          const tempPath = `${target}.${process.pid}.${Date.now()}.tmp`;
          fs.writeFileSync(tempPath, JSON.stringify(fallbackData, null, 2), "utf8");
          fs.renameSync(tempPath, target);
          return { ok: true, data: fallbackData, path: target, source: "seeded" };
        } catch {
          return { ok: true, data: fallbackData, path: target, source: "fallback" };
        }
      }

      return { ok: false, path: target, source: "fallback" };
    }
  );
}
