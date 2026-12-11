import { contextBridge, ipcRenderer, webUtils } from "electron";

interface DesktopUpdateStatus {
  state: "idle" | "checking" | "available" | "downloading" | "downloaded" | "not-available" | "error";
  version?: string;
  percent?: number;
  message?: string;
}

const themeArg = process.argv.find((arg) => arg.startsWith("--malik-theme="));
const initialTheme = themeArg?.endsWith("dark") ? "dark" : "light";

/**
 * Secure preload bridge exposing minimal desktop metadata, local SQLite database IPC,
 * native file dialogs, polyglot engine calls, and auto-updater hooks.
 */
contextBridge.exposeInMainWorld("malikDesktop", {
  platform: process.platform,
  initialTheme,
  auth: {
    signInWithGoogleExternal: () =>
      ipcRenderer.invoke("auth:googleExternal") as Promise<{
        ok: boolean;
        idToken?: string;
        error?: string;
      }>
  },
  window: {
    setThemeOverlay: (theme: "light" | "dark") =>
      ipcRenderer.invoke("window:setThemeOverlay", theme) as Promise<void>,
    minimize: () => ipcRenderer.invoke("window:minimize") as Promise<void>,
    toggleMaximize: () => ipcRenderer.invoke("window:toggleMaximize") as Promise<boolean>,
    close: () => ipcRenderer.invoke("window:close") as Promise<void>,
    isMaximized: () => ipcRenderer.invoke("window:isMaximized") as Promise<boolean>,
    onMaximizedChange: (listener: (maximized: boolean) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, maximized: boolean) => {
        listener(maximized);
      };
      ipcRenderer.on("window:maximized", handler);
      return () => {
        ipcRenderer.removeListener("window:maximized", handler);
      };
    }
  },
  system: {
    getAutoLaunch: () =>
      ipcRenderer.invoke("system:getAutoLaunch") as Promise<{
        enabled: boolean;
        packaged: boolean;
      }>,
    setAutoLaunch: (enabled: boolean) =>
      ipcRenderer.invoke("system:setAutoLaunch", enabled) as Promise<{
        ok: boolean;
        enabled: boolean;
        error?: string;
      }>,
    getCloseToTray: () =>
      ipcRenderer.invoke("system:getCloseToTray") as Promise<{
        enabled: boolean;
      }>,
    setCloseToTray: (enabled: boolean) =>
      ipcRenderer.invoke("system:setCloseToTray", enabled) as Promise<{
        ok: boolean;
        enabled: boolean;
      }>
  },
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  db: {
    getPref: <T = unknown>(key: string) => ipcRenderer.invoke("db:getPref", key) as Promise<T | null>,
    setPref: (key: string, value: unknown) =>
      ipcRenderer.invoke("db:setPref", key, value) as Promise<{ ok: boolean }>,
    info: () =>
      ipcRenderer.invoke("db:info") as Promise<{
        dbPath: string;
        sizeBytes: number;
        backupDir: string | null;
        lastBackupAt: string | null;
      }>,
    pickBackupDir: () =>
      ipcRenderer.invoke("db:pickBackupDir") as Promise<{ changed: boolean; path: string | null }>,
    backupNow: () =>
      ipcRenderer.invoke("db:backupNow") as Promise<{ ok: boolean; filePath?: string; error?: string }>,
    detectGoogleDrive: () =>
      ipcRenderer.invoke("db:detectGoogleDrive") as Promise<{
        found: boolean;
        rootPath: string | null;
        suggestedBackupDir: string | null;
      }>,
    connectGoogleDrive: () =>
      ipcRenderer.invoke("db:connectGoogleDrive") as Promise<{
        ok: boolean;
        filePath?: string;
        error?: string;
      }>,
    restoreBackup: () =>
      ipcRenderer.invoke("db:restoreBackup") as Promise<{
        ok: boolean;
        canceled?: boolean;
        filePath?: string;
        error?: string;
      }>
  },
  storage: {
    read: <T = unknown>(appId: string, key: string) =>
      ipcRenderer.invoke("storage:read", appId, key) as Promise<T | null>,
    write: (appId: string, key: string, data: unknown) =>
      ipcRenderer.invoke("storage:write", appId, key, data) as Promise<{ ok: boolean }>,
    delete: (appId: string, key: string) =>
      ipcRenderer.invoke("storage:delete", appId, key) as Promise<{ ok: boolean }>,
    list: (appId: string) =>
      ipcRenderer.invoke("storage:list", appId) as Promise<
        Array<{ key: string; updatedAt: string; sizeBytes: number }>
      >
  },
  files: {
    /** Returns the absolute disk path of a dropped/selected File (needed by Python/CLI engines). */
    getPath: (file: File) => webUtils.getPathForFile(file)
  },
  dialog: {
    openFile: (options?: Record<string, unknown>) =>
      ipcRenderer.invoke("dialog:openFile", options) as Promise<string[]>,
    saveFile: (options?: Record<string, unknown>) =>
      ipcRenderer.invoke("dialog:saveFile", options) as Promise<string | null>,
    openFolder: (title?: string) =>
      ipcRenderer.invoke("dialog:openFolder", title) as Promise<string | null>,
    openPath: (targetPath: string) =>
      ipcRenderer.invoke("shell:openPath", targetPath) as Promise<string>
  },
  engine: {
    health: () =>
      ipcRenderer.invoke("engine:health") as Promise<{
        pythonAvailable: boolean;
        pythonCommand: string | null;
        uvAvailable: boolean;
      }>,
    call: <T = unknown>(request: {
      engine: string;
      action: string;
      payload?: Record<string, unknown>;
      timeoutMs?: number;
    }) =>
      ipcRenderer.invoke("engine:call", request) as Promise<{
        ok: boolean;
        data?: T;
        error?: string;
        durationMs?: number;
      }>
  },
  tts: {
    synthesize: (text: string, voice?: string) =>
      ipcRenderer.invoke("tts:synthesize", text, voice) as Promise<{
        ok: boolean;
        dataUrl?: string;
        cached?: boolean;
        error?: string;
      }>,
    cacheInfo: () =>
      ipcRenderer.invoke("tts:cacheInfo") as Promise<{
        count: number;
        dir: string;
      }>,
    clearCache: () =>
      ipcRenderer.invoke("tts:clearCache") as Promise<{
        ok: boolean;
        removed: number;
      }>
  },
  farsca: {
    loadCurriculum: (fallbackData: unknown) =>
      ipcRenderer.invoke("farsca:loadCurriculum", fallbackData) as Promise<{
        ok: boolean;
        data?: unknown;
        path: string;
        source: "external" | "seeded" | "fallback";
      }>,
    onCurriculumChanged: (listener: (payload: { timestamp: number }) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: { timestamp: number }) => {
        listener(payload);
      };
      ipcRenderer.on("farsca:curriculumChanged", handler);
      return () => {
        ipcRenderer.removeListener("farsca:curriculumChanged", handler);
      };
    }
  },
  fizik: {
    loadWorkspace: (seedBundle?: unknown) =>
      ipcRenderer.invoke("fizik:loadWorkspace", seedBundle) as Promise<{
        ok: boolean;
        rootDir: string;
        index: unknown;
        topics: Record<string, unknown>;
      }>,
    readAnimation: (fileName: string) =>
      ipcRenderer.invoke("fizik:readAnimation", fileName) as Promise<{
        ok: boolean;
        html?: string;
        error?: string;
      }>,
    readMedia: (fileName: string) =>
      ipcRenderer.invoke("fizik:readMedia", fileName) as Promise<{
        ok: boolean;
        dataUrl?: string;
        error?: string;
      }>,
    openFolder: () => ipcRenderer.invoke("fizik:openFolder") as Promise<string>,
    onChanged: (listener: (payload: { timestamp: number; file: string }) => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        payload: { timestamp: number; file: string }
      ) => {
        listener(payload);
      };
      ipcRenderer.on("fizik:changed", handler);
      return () => {
        ipcRenderer.removeListener("fizik:changed", handler);
      };
    }
  },
  macro: {
    getStatus: () =>
      ipcRenderer.invoke("macro:getStatus") as Promise<{
        running: boolean;
        macroActive: boolean;
        config: {
          toggleKey: string;
          vKey: number;
          minCps: number;
          maxCps: number;
          beepEnabled: boolean;
        };
        error?: string;
      }>,
    start: (config?: {
      toggleKey?: string;
      vKey?: number;
      minCps?: number;
      maxCps?: number;
      beepEnabled?: boolean;
    }) =>
      ipcRenderer.invoke("macro:start", config) as Promise<{
        running: boolean;
        macroActive: boolean;
        config: {
          toggleKey: string;
          vKey: number;
          minCps: number;
          maxCps: number;
          beepEnabled: boolean;
        };
        error?: string;
      }>,
    stop: () =>
      ipcRenderer.invoke("macro:stop") as Promise<{
        running: boolean;
        macroActive: boolean;
        config: {
          toggleKey: string;
          vKey: number;
          minCps: number;
          maxCps: number;
          beepEnabled: boolean;
        };
        error?: string;
      }>,
    onStatus: (
      listener: (status: {
        running: boolean;
        macroActive: boolean;
        config: {
          toggleKey: string;
          vKey: number;
          minCps: number;
          maxCps: number;
          beepEnabled: boolean;
        };
        error?: string;
      }) => void
    ) => {
      const handler = (_event: Electron.IpcRendererEvent, status: Parameters<typeof listener>[0]) => {
        listener(status);
      };
      ipcRenderer.on("macro:status", handler);
      return () => {
        ipcRenderer.removeListener("macro:status", handler);
      };
    }
  },
  downloader: {
    checkTools: () => ipcRenderer.invoke("downloader:checkTools") as Promise<unknown>,
    installTools: () => ipcRenderer.invoke("downloader:installTools") as Promise<unknown>,
    inspect: (url: string) => ipcRenderer.invoke("downloader:inspect", url) as Promise<unknown>,
    start: (req: unknown) => ipcRenderer.invoke("downloader:start", req) as Promise<{ ok: boolean; error?: string }>,
    cancel: (id: string) => ipcRenderer.invoke("downloader:cancel", id) as Promise<boolean>,
    showInFolder: (filePath: string) => ipcRenderer.invoke("downloader:showInFolder", filePath) as Promise<boolean>,
    onProgress: (listener: (evt: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, evt: unknown) => {
        listener(evt);
      };
      ipcRenderer.on("downloader:progress", handler);
      return () => {
        ipcRenderer.removeListener("downloader:progress", handler);
      };
    }
  },
  updater: {
    check: () => ipcRenderer.invoke("updater:check") as Promise<{ ok: boolean; packaged: boolean }>,
    install: () => ipcRenderer.invoke("updater:install") as Promise<void>,
    onStatus: (listener: (status: DesktopUpdateStatus) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, status: DesktopUpdateStatus) => {
        listener(status);
      };
      ipcRenderer.on("updater:status", handler);
      return () => {
        ipcRenderer.removeListener("updater:status", handler);
      };
    }
  }
});
