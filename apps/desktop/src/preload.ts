import { contextBridge, ipcRenderer } from "electron";
import type { LocalDropStatus, MouseMacroConfig, MouseMacroStatus } from "@malik/shared";

interface DesktopUpdateStatus {
  state: "idle" | "checking" | "available" | "downloading" | "downloaded" | "not-available" | "error";
  version?: string;
  percent?: number;
  message?: string;
}

const themeArg = process.argv.find((arg) => arg.startsWith("--malik-theme="));
const initialTheme = themeArg?.endsWith("dark") ? "dark" : "light";
const sidebarArg = process.argv.find((arg) => arg.startsWith("--malik-sidebar-open="));
const initialSidebarOpen = sidebarArg ? sidebarArg.endsWith("true") : true;

/**
 * Secure preload bridge exposing minimal desktop metadata, local SQLite database IPC,
 * native file dialogs, polyglot engine calls, and auto-updater hooks.
 */
contextBridge.exposeInMainWorld("malikDesktop", {
  platform: process.platform,
  initialTheme,
  initialSidebarOpen,
  auth: {
    signInWithGoogleExternal: () =>
      ipcRenderer.invoke("auth:googleExternal") as Promise<{
        ok: boolean;
        idToken?: string;
        accessToken?: string;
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
    },
    setCompactMode: (compact: boolean, height?: number) =>
      ipcRenderer.invoke("window:setCompactMode", compact, height) as Promise<{ ok: boolean }>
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
      }>,
    getDesktopShortcut: () =>
      ipcRenderer.invoke("system:getDesktopShortcut") as Promise<{
        enabled: boolean;
      }>,
    setDesktopShortcut: (enabled: boolean) =>
      ipcRenderer.invoke("system:setDesktopShortcut", enabled) as Promise<{
        ok: boolean;
        enabled: boolean;
        error?: string;
      }>,
    uninstallSelf: () =>
      ipcRenderer.invoke("system:uninstallSelf") as Promise<{
        ok: boolean;
        error?: string;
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
    detectGoogleDrive: () =>
      ipcRenderer.invoke("db:detectGoogleDrive") as Promise<{
        found: boolean;
        rootPath: string | null;
        suggestedBackupDir: string | null;
      }>
  },
  storage: {
    read: <T = unknown>(appId: string, key: string) =>
      ipcRenderer.invoke("storage:read", appId, key) as Promise<T | null>,
    write: (appId: string, key: string, data: unknown) =>
      ipcRenderer.invoke("storage:write", appId, key, data) as Promise<{ ok: boolean }>,
    list: (appId: string) =>
      ipcRenderer.invoke("storage:list", appId) as Promise<
        Array<{ key: string; updatedAt: string; sizeBytes: number }>
      >
  },
  dialog: {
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
  macro: {
    getStatus: () => ipcRenderer.invoke("macro:getStatus") as Promise<MouseMacroStatus>,
    start: (config?: Partial<MouseMacroConfig>) =>
      ipcRenderer.invoke("macro:start", config) as Promise<MouseMacroStatus>,
    stop: () => ipcRenderer.invoke("macro:stop") as Promise<MouseMacroStatus>,
    onStatus: (listener: (status: MouseMacroStatus) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, status: MouseMacroStatus) => {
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
  drop: {
    getStatus: () => ipcRenderer.invoke("drop:getStatus") as Promise<LocalDropStatus>,
    start: () => ipcRenderer.invoke("drop:start") as Promise<LocalDropStatus>,
    stop: () => ipcRenderer.invoke("drop:stop") as Promise<LocalDropStatus>,
    addFiles: (filePaths?: string[]) =>
      ipcRenderer.invoke("drop:addFiles", filePaths) as Promise<LocalDropStatus>,
    sendText: (text: string) =>
      ipcRenderer.invoke("drop:sendText", text) as Promise<LocalDropStatus>,
    copyText: (text: string) => ipcRenderer.invoke("drop:copyText", text) as Promise<boolean>,
    removeItem: (id: string) =>
      ipcRenderer.invoke("drop:removeItem", id) as Promise<LocalDropStatus>,
    clearItems: () => ipcRenderer.invoke("drop:clearItems") as Promise<LocalDropStatus>,
    chooseReceiveDir: () =>
      ipcRenderer.invoke("drop:chooseReceiveDir") as Promise<LocalDropStatus>,
    openReceiveDir: () => ipcRenderer.invoke("drop:openReceiveDir") as Promise<boolean>,
    showInFolder: (filePath: string) =>
      ipcRenderer.invoke("drop:showInFolder", filePath) as Promise<boolean>,
    onStatus: (listener: (status: LocalDropStatus) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, status: LocalDropStatus) => {
        listener(status);
      };
      ipcRenderer.on("drop:status", handler);
      return () => {
        ipcRenderer.removeListener("drop:status", handler);
      };
    }
  },
  updater: {
    check: () => ipcRenderer.invoke("updater:check") as Promise<{ ok: boolean; packaged: boolean }>,
    install: () => ipcRenderer.invoke("updater:install") as Promise<void>,
    getOtaState: () =>
      ipcRenderer.invoke("updater:getOtaState") as Promise<{
        packaged: boolean;
        appVersion: string;
        otaVersion: string | null;
      }>,
    applyOta: (manifest: {
      version: string;
      url: string;
      checksum?: string;
      releasedAt?: string;
      notes?: string;
    }) =>
      ipcRenderer.invoke("updater:applyOta", manifest) as Promise<{
        ok: boolean;
        dir?: string;
        version?: string;
        error?: string;
      }>,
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
