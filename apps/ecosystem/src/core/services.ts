import { Capacitor, registerPlugin } from "@capacitor/core";
import type {
  EngineCallRequest,
  EngineCallResponse,
  EngineHealth,
  StorageEntryMeta
} from "@malik/shared";
import { cloudSync } from "./cloudSync";
import {
  publishFarscaCurriculumToCloud,
  readCachedCloudFarsca
} from "./contentSync";
import {
  idbGetPref,
  idbListAppData,
  idbReadAppData,
  idbSetPref,
  idbWriteAppData
} from "./idbStorage";
import type { EcosystemServices } from "./types";

interface NativeTtsPlugin {
  synthesize(options: { text: string; voice?: string }): Promise<{
    ok: boolean;
    dataUrl?: string;
    cached?: boolean;
    error?: string;
  }>;
  cacheInfo(): Promise<{ count: number; dir: string }>;
  clearCache(): Promise<{ ok: boolean; removed: number }>;
}

const NativeTts = registerPlugin<NativeTtsPlugin>("NativeTts");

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

    async detectGoogleDrive() {
      if (window.malikDesktop?.db?.detectGoogleDrive) {
        return window.malikDesktop.db.detectGoogleDrive();
      }
      return { found: false, rootPath: null, suggestedBackupDir: null };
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

    async list(appId: string): Promise<StorageEntryMeta[]> {
      if (window.malikDesktop?.storage) {
        return window.malikDesktop.storage.list(appId);
      }
      return idbListAppData(appId);
    }
  },

  dialog: {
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
      if (Capacitor.isNativePlatform()) {
        try {
          return await NativeTts.synthesize({ text, voice });
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Native TTS çağrısı başarısız oldu."
          };
        }
      }
      return { ok: false, error: "TTS servisi yalnızca Masaüstü veya Android istemcisinde çalışır." };
    },
    async cacheInfo() {
      if (window.malikDesktop?.tts) {
        return window.malikDesktop.tts.cacheInfo();
      }
      if (Capacitor.isNativePlatform()) {
        try {
          return await NativeTts.cacheInfo();
        } catch {
          return { count: 0, dir: "" };
        }
      }
      return { count: 0, dir: "" };
    },
    async clearCache() {
      if (window.malikDesktop?.tts) {
        return window.malikDesktop.tts.clearCache();
      }
      if (Capacitor.isNativePlatform()) {
        try {
          return await NativeTts.clearCache();
        } catch {
          return { ok: false, removed: 0 };
        }
      }
      return { ok: false, removed: 0 };
    }
  },

  farsca: {
    async loadCurriculum(fallbackData: unknown) {
      const score = (d: unknown): number => {
        if (!d || typeof d !== "object") return 0;
        const obj = d as { lessons?: unknown[]; words?: unknown[] };
        const l = Array.isArray(obj.lessons) ? obj.lessons.length : 0;
        const w = Array.isArray(obj.words) ? obj.words.length : 0;
        return l * 1000 + w;
      };
      const fallbackScore = score(fallbackData);

      if (window.malikDesktop?.farsca) {
        const res = await window.malikDesktop.farsca.loadCurriculum(fallbackData);
        if (res.ok && res.data && score(res.data) >= fallbackScore) {
          void publishFarscaCurriculumToCloud(res.data);
          return res;
        }
        // Bundled curriculum is newer than stale local hub file — use bundled and sync to cloud
        void publishFarscaCurriculumToCloud(fallbackData);
        return {
          ok: true,
          data: fallbackData,
          path: "bundled/farsca/curriculum.json",
          source: "fallback" as const
        };
      }
      const cloudCached = await readCachedCloudFarsca();
      if (cloudCached && score(cloudCached) >= fallbackScore) {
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
          if (score(data) >= fallbackScore) {
            return {
              ok: true,
              data,
              path: "offline-hubs/farsca/curriculum.json",
              source: "external" as const
            };
          }
        }
      } catch {
        // Fall through to bundled fallback data
      }
      return { ok: true, data: fallbackData, path: "bundled/farsca/curriculum.json", source: "fallback" as const };
    },
    onCurriculumChanged(listener: (payload: { timestamp: number }) => void) {
      if (window.malikDesktop?.farsca?.onCurriculumChanged) {
        return window.malikDesktop.farsca.onCurriculumChanged(listener);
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
