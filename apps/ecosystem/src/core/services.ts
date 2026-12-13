import type {
  BackupResult,
  DatabaseInfo,
  EngineCallRequest,
  EngineCallResponse,
  EngineHealth,
  OpenFileOptions,
  SaveFileOptions,
  StorageEntryMeta
} from "@malik/shared";
import { cloudSync } from "./cloudSync";
import {
  publishFarscaCurriculumToCloud,
  publishFizikContentToCloud,
  readCachedCloudFarsca,
  readCachedCloudFizik
} from "./contentSync";
import {
  idbDeleteAppData,
  idbGetPref,
  idbListAppData,
  idbReadAppData,
  idbSetPref,
  idbWriteAppData
} from "./idbStorage";
import type { EcosystemServices } from "./types";

function sanitizeAssetName(fileName: string): string | null {
  const clean = fileName.trim();
  if (!clean || clean.includes("..") || clean.includes("/") || clean.includes("\\")) {
    return null;
  }
  return clean;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Medya okunamadı"));
    reader.readAsDataURL(blob);
  });
}

function resolveOfflineHubUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, "");
  if (typeof window !== "undefined" && window.location.protocol === "file:") {
    return `./${clean}`;
  }
  return `/${clean}`;
}

export const ecosystemServices: EcosystemServices = {
  db: {
    async getPref<T = unknown>(key: string): Promise<T | null> {
      if (window.malikDesktop?.db) {
        return window.malikDesktop.db.getPref<T>(key);
      }
      return idbGetPref<T>(key);
    },

    async setPref(key: string, value: unknown): Promise<boolean> {
      let ok = false;
      if (window.malikDesktop?.db) {
        const res = await window.malikDesktop.db.setPref(key, value);
        ok = res.ok;
      } else {
        ok = await idbSetPref(key, value);
      }
      if (ok) cloudSync.notifyLocalPrefWrite(key, value);
      return ok;
    },

    async info(): Promise<DatabaseInfo | null> {
      if (window.malikDesktop?.db) {
        return window.malikDesktop.db.info();
      }
      return null;
    },

    async pickBackupDir(): Promise<{ changed: boolean; path: string | null }> {
      if (window.malikDesktop?.db) {
        return window.malikDesktop.db.pickBackupDir();
      }
      return { changed: false, path: null };
    },

    async backupNow(): Promise<BackupResult> {
      if (window.malikDesktop?.db) {
        return window.malikDesktop.db.backupNow();
      }
      return {
        ok: false,
        error: "Veritabanı yedekleme yalnızca Masaüstü (Electron) istemcisinde çalışır."
      };
    },

    async detectGoogleDrive() {
      if (window.malikDesktop?.db?.detectGoogleDrive) {
        return window.malikDesktop.db.detectGoogleDrive();
      }
      return { found: false, rootPath: null, suggestedBackupDir: null };
    },

    async connectGoogleDrive(): Promise<BackupResult> {
      if (window.malikDesktop?.db?.connectGoogleDrive) {
        return window.malikDesktop.db.connectGoogleDrive();
      }
      return {
        ok: false,
        error: "Google Drive bağlantısı yalnızca Masaüstü (Electron) istemcisinde çalışır."
      };
    },

    async restoreBackup() {
      if (window.malikDesktop?.db?.restoreBackup) {
        return window.malikDesktop.db.restoreBackup();
      }
      return {
        ok: false,
        error: "Yedek geri yükleme yalnızca Masaüstü (Electron) istemcisinde çalışır."
      };
    }
  },

  storage: {
    async read<T = unknown>(appId: string, key: string): Promise<T | null> {
      if (window.malikDesktop?.storage) {
        return window.malikDesktop.storage.read<T>(appId, key);
      }
      return idbReadAppData<T>(appId, key);
    },

    async write(appId: string, key: string, data: unknown): Promise<boolean> {
      let ok = false;
      if (window.malikDesktop?.storage) {
        const res = await window.malikDesktop.storage.write(appId, key, data);
        ok = res.ok;
      } else {
        ok = await idbWriteAppData(appId, key, data);
      }
      if (ok) cloudSync.notifyLocalAppDataWrite(appId, key, data);
      return ok;
    },

    async delete(appId: string, key: string): Promise<boolean> {
      let ok = false;
      if (window.malikDesktop?.storage) {
        const res = await window.malikDesktop.storage.delete(appId, key);
        ok = res.ok;
      } else {
        ok = await idbDeleteAppData(appId, key);
      }
      if (ok) cloudSync.notifyLocalAppDataDelete(appId, key);
      return ok;
    },

    async list(appId: string): Promise<StorageEntryMeta[]> {
      if (window.malikDesktop?.storage) {
        return window.malikDesktop.storage.list(appId);
      }
      return idbListAppData(appId);
    }
  },

  files: {
    getPath(file: File): string | null {
      if (window.malikDesktop?.files) {
        try {
          return window.malikDesktop.files.getPath(file) || null;
        } catch {
          return null;
        }
      }
      return null;
    }
  },

  dialog: {
    async openFile(options?: OpenFileOptions): Promise<string[]> {
      if (window.malikDesktop?.dialog) {
        return window.malikDesktop.dialog.openFile(options);
      }
      return [];
    },

    async saveFile(options?: SaveFileOptions): Promise<string | null> {
      if (window.malikDesktop?.dialog) {
        return window.malikDesktop.dialog.saveFile(options);
      }
      return null;
    },

    async openFolder(title?: string): Promise<string | null> {
      if (window.malikDesktop?.dialog) {
        return window.malikDesktop.dialog.openFolder(title);
      }
      return null;
    },

    async openPath(targetPath: string): Promise<string> {
      if (window.malikDesktop?.dialog) {
        return window.malikDesktop.dialog.openPath(targetPath);
      }
      return "";
    }
  },

  engine: {
    async health(): Promise<EngineHealth> {
      if (window.malikDesktop?.engine) {
        return window.malikDesktop.engine.health();
      }
      return {
        pythonAvailable: false,
        pythonCommand: null,
        uvAvailable: false
      };
    },

    async call<T = unknown>(request: EngineCallRequest): Promise<EngineCallResponse<T>> {
      if (window.malikDesktop?.engine) {
        return window.malikDesktop.engine.call<T>(request);
      }
      return {
        ok: false,
        error: "Arka plan motorları yalnızca Masaüstü (Electron) istemcisinde çalışır."
      };
    }
  },

  tts: {
    async synthesize(text: string, voice?: string) {
      if (window.malikDesktop?.tts) {
        return window.malikDesktop.tts.synthesize(text, voice);
      }
      return { ok: false, error: "TTS servisi yalnızca Masaüstü istemcisinde çalışır." };
    },
    async cacheInfo() {
      if (window.malikDesktop?.tts) {
        return window.malikDesktop.tts.cacheInfo();
      }
      return { count: 0, dir: "" };
    },
    async clearCache() {
      if (window.malikDesktop?.tts) {
        return window.malikDesktop.tts.clearCache();
      }
      return { ok: false, removed: 0 };
    }
  },

  farsca: {
    async loadCurriculum(fallbackData: unknown) {
      if (window.malikDesktop?.farsca) {
        const res = await window.malikDesktop.farsca.loadCurriculum(fallbackData);
        if (res.ok && res.data) {
          void publishFarscaCurriculumToCloud(res.data);
        }
        return res;
      }
      const cloudCached = await readCachedCloudFarsca();
      if (cloudCached) {
        return {
          ok: true,
          data: cloudCached,
          path: "firebase/content/farsca",
          source: "external" as const
        };
      }
      try {
        const res = await fetch(resolveOfflineHubUrl("offline-hubs/farsca/curriculum.json"), {
          cache: "no-cache"
        });
        if (res.ok) {
          const data = await res.json();
          return {
            ok: true,
            data,
            path: "offline-hubs/farsca/curriculum.json",
            source: "external" as const
          };
        }
      } catch {
        // Fall through to bundled fallback data
      }
      return { ok: true, data: fallbackData, path: "", source: "fallback" as const };
    },
    onCurriculumChanged(listener: (payload: { timestamp: number }) => void) {
      if (window.malikDesktop?.farsca?.onCurriculumChanged) {
        return window.malikDesktop.farsca.onCurriculumChanged(listener);
      }
      return () => {};
    }
  },

  fizik: {
    async loadWorkspace(seedBundle?: unknown) {
      if (window.malikDesktop?.fizik) {
        const res = await window.malikDesktop.fizik.loadWorkspace(seedBundle);
        if (res.ok && res.topics && Object.keys(res.topics).length > 0) {
          void publishFizikContentToCloud(res.index, res.topics);
        }
        return res;
      }
      const cloudCached = await readCachedCloudFizik();
      if (cloudCached) {
        return {
          ok: true,
          rootDir: "firebase/content/fizik",
          index: cloudCached.index ?? null,
          topics: cloudCached.topics
        };
      }
      try {
        const res = await fetch(resolveOfflineHubUrl("offline-hubs/fizik/bundle.json"), {
          cache: "no-cache"
        });
        if (res.ok) {
          const bundled = (await res.json()) as { index?: unknown; topics?: Record<string, unknown> };
          if (bundled && bundled.topics && Object.keys(bundled.topics).length > 0) {
            return {
              ok: true,
              rootDir: "offline-hubs/fizik",
              index: bundled.index ?? null,
              topics: bundled.topics
            };
          }
        }
      } catch {
        // Fall through to seedBundle
      }
      const b = seedBundle as { index?: unknown; topics?: Record<string, unknown> } | undefined;
      return { ok: true, rootDir: "", index: b?.index ?? null, topics: b?.topics ?? {} };
    },
    async readAnimation(fileName: string) {
      if (window.malikDesktop?.fizik) {
        return window.malikDesktop.fizik.readAnimation(fileName);
      }
      const clean = sanitizeAssetName(fileName);
      if (!clean) {
        return { ok: false, error: "Geçersiz animasyon dosya adı." };
      }
      try {
        const res = await fetch(
          resolveOfflineHubUrl(`offline-hubs/fizik/animations/${encodeURIComponent(clean)}`),
          { cache: "no-cache" }
        );
        if (res.ok) {
          return { ok: true, html: await res.text() };
        }
      } catch {
        // Fall through to error
      }
      return { ok: false, error: "Animasyon çevrimdışı pakette bulunamadı." };
    },
    async readMedia(fileName: string) {
      if (window.malikDesktop?.fizik) {
        return window.malikDesktop.fizik.readMedia(fileName);
      }
      const clean = sanitizeAssetName(fileName);
      if (!clean) {
        return { ok: false, error: "Geçersiz medya dosya adı." };
      }
      try {
        const res = await fetch(
          resolveOfflineHubUrl(`offline-hubs/fizik/media/${encodeURIComponent(clean)}`),
          { cache: "no-cache" }
        );
        if (res.ok) {
          const dataUrl = await blobToDataUrl(await res.blob());
          return { ok: true, dataUrl };
        }
      } catch {
        // Fall through to error
      }
      return { ok: false, error: "Medya çevrimdışı pakette bulunamadı." };
    },
    async openFolder() {
      if (window.malikDesktop?.fizik) {
        return window.malikDesktop.fizik.openFolder();
      }
      return "";
    },
    onChanged(listener: (payload: { timestamp: number; file: string }) => void) {
      if (window.malikDesktop?.fizik) {
        return window.malikDesktop.fizik.onChanged(listener);
      }
      return () => {};
    }
  },

  macro: {
    async getStatus() {
      if (window.malikDesktop?.macro) {
        return window.malikDesktop.macro.getStatus();
      }
      return {
        running: false,
        leftActive: false,
        rightActive: false,
        config: {
          left: { enabled: true, mode: "hold", toggleKey: "Sol Tık", vKey: 0x01, minCps: 10, maxCps: 14 },
          right: { enabled: true, mode: "toggle", toggleKey: "F", vKey: 0x46, minCps: 10, maxCps: 14 },
          beepEnabled: true
        }
      };
    },
    async start(config) {
      if (window.malikDesktop?.macro) {
        return window.malikDesktop.macro.start(config);
      }
      return {
        running: false,
        leftActive: false,
        rightActive: false,
        config: {
          left: config?.left ?? { enabled: true, mode: "hold", toggleKey: "Sol Tık", vKey: 0x01, minCps: 10, maxCps: 14 },
          right: config?.right ?? { enabled: true, mode: "toggle", toggleKey: "F", vKey: 0x46, minCps: 10, maxCps: 14 },
          beepEnabled: config?.beepEnabled ?? true
        },
        error: "Fare makrosu yalnızca Windows Masaüstü (Electron) istemcisinde çalışır."
      };
    },
    async stop() {
      if (window.malikDesktop?.macro) {
        return window.malikDesktop.macro.stop();
      }
      return {
        running: false,
        leftActive: false,
        rightActive: false,
        config: {
          left: { enabled: true, mode: "hold", toggleKey: "Sol Tık", vKey: 0x01, minCps: 10, maxCps: 14 },
          right: { enabled: true, mode: "toggle", toggleKey: "F", vKey: 0x46, minCps: 10, maxCps: 14 },
          beepEnabled: true
        }
      };
    },
    onStatus(listener) {
      if (window.malikDesktop?.macro) {
        return window.malikDesktop.macro.onStatus(listener);
      }
      return () => {};
    }
  },

  downloader: {
    async checkTools() {
      if (window.malikDesktop?.downloader) {
        return window.malikDesktop.downloader.checkTools();
      }
      return {
        ytDlpAvailable: false,
        ytDlpVersion: null,
        ffmpegAvailable: false,
        binDir: "",
        installing: false
      };
    },
    async installTools() {
      if (window.malikDesktop?.downloader) {
        return window.malikDesktop.downloader.installTools();
      }
      return {
        ytDlpAvailable: false,
        ytDlpVersion: null,
        ffmpegAvailable: false,
        binDir: "",
        installing: false,
        installMessage: "İndirme motoru yalnızca Masaüstü istemcisinde kurulabilir."
      };
    },
    async inspect(url) {
      if (window.malikDesktop?.downloader) {
        return window.malikDesktop.downloader.inspect(url);
      }
      return {
        ok: false,
        url,
        error: "Medya çözümleme yalnızca Masaüstü (Electron) istemcisinde çalışır."
      };
    },
    async start(req) {
      if (window.malikDesktop?.downloader) {
        return window.malikDesktop.downloader.start(req);
      }
      return { ok: false, error: "İndirme yalnızca Masaüstü istemcisinde çalışır." };
    },
    async cancel(id) {
      if (window.malikDesktop?.downloader) {
        return window.malikDesktop.downloader.cancel(id);
      }
      return false;
    },
    async showInFolder(filePath) {
      if (window.malikDesktop?.downloader) {
        return window.malikDesktop.downloader.showInFolder(filePath);
      }
      return false;
    },
    onProgress(listener) {
      if (window.malikDesktop?.downloader) {
        return window.malikDesktop.downloader.onProgress(listener);
      }
      return () => {};
    }
  },

  system: {
    async getAutoLaunch() {
      if (window.malikDesktop?.system?.getAutoLaunch) {
        const res = await window.malikDesktop.system.getAutoLaunch();
        return { ...res, supported: true };
      }
      return { enabled: false, packaged: false, supported: false };
    },

    async setAutoLaunch(enabled: boolean) {
      if (window.malikDesktop?.system?.setAutoLaunch) {
        return window.malikDesktop.system.setAutoLaunch(enabled);
      }
      return {
        ok: false,
        enabled: false,
        error: "Başlangıçta çalıştırma yalnızca Masaüstü (Electron) istemcisinde kullanılabilir."
      };
    },

    async getCloseToTray() {
      if (window.malikDesktop?.system?.getCloseToTray) {
        const res = await window.malikDesktop.system.getCloseToTray();
        return { enabled: Boolean(res.enabled), supported: true };
      }
      return { enabled: false, supported: false };
    },

    async setCloseToTray(enabled: boolean) {
      if (window.malikDesktop?.system?.setCloseToTray) {
        return window.malikDesktop.system.setCloseToTray(enabled);
      }
      return { ok: false, enabled: false };
    }
  }
};
