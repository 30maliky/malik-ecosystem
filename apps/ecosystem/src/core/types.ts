import type { ReactNode } from "react";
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
import type { ClientRuntime } from "../lib/runtime";

export interface EcosystemNavItem {
  id: string;
  label: string;
  description: string;
  icon: ReactNode;
}

export interface EcosystemNavSection {
  id: string;
  label: string;
  items: EcosystemNavItem[];
}

export interface EcosystemServices {
  db: {
    getPref: <T = unknown>(key: string) => Promise<T | null>;
    setPref: (key: string, value: unknown) => Promise<boolean>;
    info: () => Promise<DatabaseInfo | null>;
    pickBackupDir: () => Promise<{ changed: boolean; path: string | null }>;
    backupNow: () => Promise<BackupResult>;
    detectGoogleDrive: () => Promise<{
      found: boolean;
      rootPath: string | null;
      suggestedBackupDir: string | null;
    }>;
    connectGoogleDrive: () => Promise<BackupResult>;
    restoreBackup: () => Promise<{
      ok: boolean;
      canceled?: boolean;
      filePath?: string;
      error?: string;
    }>;
  };
  storage: {
    read: <T = unknown>(appId: string, key: string) => Promise<T | null>;
    write: (appId: string, key: string, data: unknown) => Promise<boolean>;
    delete: (appId: string, key: string) => Promise<boolean>;
    list: (appId: string) => Promise<StorageEntryMeta[]>;
  };
  files: {
    getPath: (file: File) => string | null;
  };
  dialog: {
    openFile: (options?: OpenFileOptions) => Promise<string[]>;
    saveFile: (options?: SaveFileOptions) => Promise<string | null>;
    openFolder: (title?: string) => Promise<string | null>;
    openPath: (targetPath: string) => Promise<string>;
  };
  engine: {
    health: () => Promise<EngineHealth>;
    call: <T = unknown>(request: EngineCallRequest) => Promise<EngineCallResponse<T>>;
  };
  tts: {
    synthesize: (text: string, voice?: string) => Promise<{
      ok: boolean;
      dataUrl?: string;
      cached?: boolean;
      error?: string;
    }>;
    cacheInfo: () => Promise<{ count: number; dir: string }>;
    clearCache: () => Promise<{ ok: boolean; removed: number }>;
  };
  farsca: {
    loadCurriculum: (fallbackData: unknown) => Promise<{
      ok: boolean;
      data?: unknown;
      path: string;
      source: "external" | "seeded" | "fallback";
    }>;
    onCurriculumChanged: (listener: (payload: { timestamp: number }) => void) => () => void;
  };
  fizik: {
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
  macro: {
    getStatus: () => Promise<MouseMacroStatus>;
    start: (config?: Partial<MouseMacroConfig>) => Promise<MouseMacroStatus>;
    stop: () => Promise<MouseMacroStatus>;
    onStatus: (listener: (status: MouseMacroStatus) => void) => () => void;
  };
  downloader: {
    checkTools: () => Promise<DownloaderToolStatus>;
    installTools: () => Promise<DownloaderToolStatus>;
    inspect: (url: string) => Promise<MediaInspectResult>;
    start: (req: DownloadJobRequest) => Promise<{ ok: boolean; error?: string }>;
    cancel: (id: string) => Promise<boolean>;
    showInFolder: (filePath: string) => Promise<boolean>;
    onProgress: (listener: (evt: DownloadProgressEvent) => void) => () => void;
  };
  system: {
    getAutoLaunch: () => Promise<{ enabled: boolean; packaged: boolean; supported: boolean }>;
    setAutoLaunch: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean; error?: string }>;
    getCloseToTray: () => Promise<{ enabled: boolean; supported: boolean }>;
    setCloseToTray: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean }>;
  };
}

export interface AppRuntimeContext {
  appId: string;
  routeId: string;
  navigate: (routeId: string) => void;
  goToHub: () => void;
  runtime: ClientRuntime;
  services: EcosystemServices;
}

export type EcosystemHubKind = "page" | "tool";

export interface ToolModalProps {
  open: boolean;
  onClose: () => void;
  openApp: (appId: string, routeId?: string) => void;
  ctx: AppRuntimeContext;
}

/**
 * Contract implemented by every auto-discovered app in `src/apps/<id>/manifest.tsx`.
 * Supports two first-class Hub kinds:
 * - `"page"` (default): Full multi-page workspace opened inside AppHost (Sidebar + Topbar).
 * - `"tool"`: Code/utility Hub opened directly in a floating Modal without leaving the current screen.
 */
export interface EcosystemAppDefinition {
  id: string;
  /** Hub architecture kind: `"page"` (full workspace) or `"tool"` (modal/code utility). Default: `"page"`. */
  kind?: EcosystemHubKind;
  name: string;
  subtitle?: string;
  description: string;
  order?: number;
  /** When true, omitted from the Hub launcher grid (still accessible via dedicated button / Ctrl+K). */
  hiddenFromHub?: boolean;
  /** When true, omitted automatically on native mobile (Capacitor Android/iOS) runtimes. */
  desktopOnly?: boolean;
  icon: ReactNode;
  defaultRoute: string;
  /** Custom placeholder text for this app's Sidebar search input. */
  searchPlaceholder?: string;
  navSections: EcosystemNavSection[];
  /** Optional React hook returning dynamic live nav sections (e.g. per-topic Sidebar items). */
  useNavSections?: () => EcosystemNavSection[];
  renderPage: (routeId: string, ctx: AppRuntimeContext) => ReactNode;
  /** Optional background preloader that warms up lazy page chunks once the Hub is entered. */
  preloadPages?: () => void;
  /** Required for `kind: "tool"` hubs — renders the interactive control modal. */
  renderModal?: (props: ToolModalProps) => ReactNode;
  /** Optional live status hook for `kind: "tool"` hubs (e.g. displays a live active badge on Hub cards). */
  useToolStatus?: () => { active: boolean; label?: string };
  renderTopbarMiddle?: (routeId: string, ctx: AppRuntimeContext) => ReactNode;
  /** Optional custom 54px bottom bar for this app's Sidebar. */
  renderSidebarBottom?: (ctx: AppRuntimeContext) => ReactNode;
}
