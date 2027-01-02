import type {
  DownloaderToolStatus,
  DownloadJobRequest,
  DownloadProgressEvent,
  EngineCallRequest,
  EngineCallResponse,
  EngineHealth,
  LocalDropStatus,
  MediaInspectResult,
  MouseMacroConfig,
  MouseMacroStatus,
  StorageEntryMeta
} from "@malik/shared";

export interface DesktopUpdateStatus {
  state:
    | "idle"
    | "checking"
    | "available"
    | "downloading"
    | "downloaded"
    | "not-available"
    | "error";
  version?: string;
  percent?: number;
  message?: string;
}

interface DesktopBridge {
  platform: string;
  initialTheme?: "light" | "dark";
  initialSidebarOpen?: boolean;
  isQuickMemoryWindow?: boolean;
  auth?: {
    signInWithGoogleExternal: () => Promise<{
      ok: boolean;
      idToken?: string;
      accessToken?: string;
      fallbackPopup?: boolean;
      error?: string;
    }>;
  };
  window?: {
    setThemeOverlay: (theme: "light" | "dark") => Promise<void>;
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximizedChange: (listener: (maximized: boolean) => void) => () => void;
    onThemeChanged?: (listener: (theme: "light" | "dark") => void) => () => void;
  };
  system?: {
    getAutoLaunch: () => Promise<{ enabled: boolean; packaged: boolean }>;
    setAutoLaunch: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean; error?: string }>;
    getCloseToTray?: () => Promise<{ enabled: boolean }>;
    setCloseToTray?: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean }>;
  };
  versions: {
    electron: string;
    chrome: string;
    node: string;
  };
  db?: {
    getPref: <T = unknown>(key: string) => Promise<T | null>;
    setPref: (key: string, value: unknown) => Promise<{ ok: boolean }>;
  };
  storage?: {
    read: <T = unknown>(appId: string, key: string) => Promise<T | null>;
    write: (appId: string, key: string, data: unknown) => Promise<{ ok: boolean }>;
    list: (appId: string) => Promise<StorageEntryMeta[]>;
    onExternalWrite?: (listener: (payload: { appId: string; key: string }) => void) => () => void;
  };
  dialog?: {
    openPath: (targetPath: string) => Promise<string>;
  };
  engine?: {
    health: () => Promise<EngineHealth>;
    call: <T = unknown>(request: EngineCallRequest) => Promise<EngineCallResponse<T>>;
  };
  tts?: {
    synthesize: (text: string, voice?: string) => Promise<{
      ok: boolean;
      dataUrl?: string;
      cached?: boolean;
      error?: string;
    }>;
    cacheInfo: () => Promise<{ count: number; dir: string }>;
    clearCache: () => Promise<{ ok: boolean; removed: number }>;
  };
  macro?: {
    getStatus: () => Promise<MouseMacroStatus>;
    start: (config?: Partial<MouseMacroConfig>) => Promise<MouseMacroStatus>;
    stop: () => Promise<MouseMacroStatus>;
    onStatus: (listener: (status: MouseMacroStatus) => void) => () => void;
  };
  downloader?: {
    checkTools: () => Promise<DownloaderToolStatus>;
    installTools: () => Promise<DownloaderToolStatus>;
    inspect: (url: string) => Promise<MediaInspectResult>;
    start: (req: DownloadJobRequest) => Promise<{ ok: boolean; error?: string }>;
    cancel: (id: string) => Promise<boolean>;
    showInFolder: (filePath: string) => Promise<boolean>;
    onProgress: (listener: (evt: DownloadProgressEvent) => void) => () => void;
  };
  drop?: {
    getStatus: () => Promise<LocalDropStatus>;
    start: () => Promise<LocalDropStatus>;
    stop: () => Promise<LocalDropStatus>;
    addFiles: (filePaths?: string[]) => Promise<LocalDropStatus>;
    getPathForFile?: (file: File) => string;
    sendText: (text: string) => Promise<LocalDropStatus>;
    copyText: (text: string) => Promise<boolean>;
    removeItem: (id: string) => Promise<LocalDropStatus>;
    clearItems: () => Promise<LocalDropStatus>;
    chooseReceiveDir: () => Promise<LocalDropStatus>;
    openReceiveDir: () => Promise<boolean>;
    showInFolder: (filePath: string) => Promise<boolean>;
    onStatus: (listener: (status: LocalDropStatus) => void) => () => void;
  };
  clipboard?: {
    getState: () => Promise<{
      watching: boolean;
      shortcut: string | null;
      recentBuffer: Array<{ text: string; ts: number }>;
    }>;
    setWatching: (enabled: boolean) => Promise<{ watching: boolean }>;
    readText: () => Promise<string>;
    writeText: (text: string) => Promise<boolean>;
    notifyVaultUpdated?: () => Promise<boolean>;
    hideQuickWindow?: () => Promise<boolean>;
    returnFocus: () => Promise<boolean>;
    onChanged: (listener: (entry: { text: string; ts: number }) => void) => () => void;
    onWatchChanged?: (listener: (watching: boolean) => void) => () => void;
    onVaultUpdated?: (listener: () => void) => () => void;
    onQuickShow?: (
      listener: (payload: { toolId: "memory" | "downloader" | "drop" | "macro" }) => void
    ) => () => void;
    onQuickHide?: (listener: () => void) => () => void;
    onQuickOpen: (
      listener: (payload: {
        toolId: "memory" | "downloader" | "drop" | "macro";
        fromBackground: boolean;
      }) => void
    ) => () => void;
  };
  updater?: {
    check: () => Promise<{ ok: boolean; packaged: boolean }>;
    install: () => Promise<void>;
    onStatus: (listener: (status: DesktopUpdateStatus) => void) => () => void;
    getOtaState?: () => Promise<{ packaged: boolean; appVersion: string; otaVersion: string | null }>;
    applyOta?: (manifest: {
      version: string;
      url: string;
      checksum?: string;
      releasedAt?: string;
      notes?: string;
    }) => Promise<{ ok: boolean; version?: string; error?: string }>;
  };
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

declare global {
  interface Window {
    malikDesktop?: DesktopBridge;
    Capacitor?: CapacitorBridge;
  }
}

export interface ClientRuntime {
  kind: "desktop" | "mobile" | "web";
  label: string;
  detail: string;
}

export function getClientRuntime(): ClientRuntime {
  if (typeof window !== "undefined" && window.malikDesktop) {
    return {
      kind: "desktop",
      label: "Desktop",
      detail: `Electron ${window.malikDesktop.versions.electron} · ${window.malikDesktop.platform}`
    };
  }

  if (typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.()) {
    const platform = window.Capacitor.getPlatform?.() ?? "mobile";
    return {
      kind: "mobile",
      label: "Mobile",
      detail: `Capacitor · ${platform}`
    };
  }

  return {
    kind: "web",
    label: "Web",
    detail: "Browser Client"
  };
}
