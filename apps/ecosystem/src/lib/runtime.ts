import type {
  BackupResult,
  DatabaseInfo,
  DownloaderToolStatus,
  DownloadJobRequest,
  DownloadProgressEvent,
  EngineCallRequest,
  EngineCallResponse,
  EngineHealth,
  MediaInspectResult,
  MouseMacroConfig,
  MouseMacroStatus,
  OpenFileOptions,
  SaveFileOptions,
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
    info: () => Promise<DatabaseInfo>;
    pickBackupDir: () => Promise<{ changed: boolean; path: string | null }>;
    backupNow: () => Promise<BackupResult>;
    detectGoogleDrive?: () => Promise<{
      found: boolean;
      rootPath: string | null;
      suggestedBackupDir: string | null;
    }>;
    connectGoogleDrive?: () => Promise<BackupResult>;
    restoreBackup?: () => Promise<{
      ok: boolean;
      canceled?: boolean;
      filePath?: string;
      error?: string;
    }>;
  };
  storage?: {
    read: <T = unknown>(appId: string, key: string) => Promise<T | null>;
    write: (appId: string, key: string, data: unknown) => Promise<{ ok: boolean }>;
    delete: (appId: string, key: string) => Promise<{ ok: boolean }>;
    list: (appId: string) => Promise<StorageEntryMeta[]>;
  };
  files?: {
    getPath: (file: File) => string;
  };
  dialog?: {
    openFile: (options?: OpenFileOptions) => Promise<string[]>;
    saveFile: (options?: SaveFileOptions) => Promise<string | null>;
    openFolder: (title?: string) => Promise<string | null>;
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
  farsca?: {
    loadCurriculum: (fallbackData: unknown) => Promise<{
      ok: boolean;
      data?: unknown;
      path: string;
      source: "external" | "seeded" | "fallback";
    }>;
    onCurriculumChanged?: (listener: (payload: { timestamp: number }) => void) => () => void;
  };
  fizik?: {
    loadWorkspace: (seedBundle?: unknown) => Promise<{
      ok: boolean;
      rootDir: string;
      index: unknown;
      topics: Record<string, unknown>;
    }>;
    readAnimation: (fileName: string) => Promise<{
      ok: boolean;
      html?: string;
      error?: string;
    }>;
    readMedia: (fileName: string) => Promise<{
      ok: boolean;
      dataUrl?: string;
      error?: string;
    }>;
    openFolder: () => Promise<string>;
    onChanged: (listener: (payload: { timestamp: number; file: string }) => void) => () => void;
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
  updater?: {
    check: () => Promise<{ ok: boolean; packaged: boolean }>;
    install: () => Promise<void>;
    onStatus: (listener: (status: DesktopUpdateStatus) => void) => () => void;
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
