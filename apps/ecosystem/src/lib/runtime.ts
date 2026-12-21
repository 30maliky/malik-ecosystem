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
  auth?: {
    signInWithGoogleExternal: () => Promise<{
      ok: boolean;
      idToken?: string;
      accessToken?: string;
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
    setCompactMode?: (compact: boolean, height?: number) => Promise<{ ok: boolean }>;
  };
  system?: {
    getAutoLaunch: () => Promise<{ enabled: boolean; packaged: boolean }>;
    setAutoLaunch: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean; error?: string }>;
    getCloseToTray?: () => Promise<{ enabled: boolean }>;
    setCloseToTray?: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean }>;
    getDesktopShortcut?: () => Promise<{ enabled: boolean }>;
    setDesktopShortcut?: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean; error?: string }>;
    uninstallSelf?: () => Promise<{ ok: boolean; error?: string }>;
  };
  versions: {
    electron: string;
    chrome: string;
    node: string;
  };
  db?: {
    getPref: <T = unknown>(key: string) => Promise<T | null>;
    setPref: (key: string, value: unknown) => Promise<{ ok: boolean }>;
    detectGoogleDrive?: () => Promise<{
      found: boolean;
      rootPath: string | null;
      suggestedBackupDir: string | null;
    }>;
  };
  storage?: {
    read: <T = unknown>(appId: string, key: string) => Promise<T | null>;
    write: (appId: string, key: string, data: unknown) => Promise<{ ok: boolean }>;
    list: (appId: string) => Promise<StorageEntryMeta[]>;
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
    sendText: (text: string) => Promise<LocalDropStatus>;
    copyText: (text: string) => Promise<boolean>;
    removeItem: (id: string) => Promise<LocalDropStatus>;
    clearItems: () => Promise<LocalDropStatus>;
    chooseReceiveDir: () => Promise<LocalDropStatus>;
    openReceiveDir: () => Promise<boolean>;
    showInFolder: (filePath: string) => Promise<boolean>;
    onStatus: (listener: (status: LocalDropStatus) => void) => () => void;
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
