import { useSyncExternalStore } from "react";
import type {
  DownloaderToolStatus,
  DownloadFormat,
  DownloadJobStatus,
  DownloadProgressEvent,
  DownloadQuality
} from "@malik/shared";
import { ecosystemServices } from "../../core/services";

export interface DownloaderPrefs {
  outputDir: string;
  driveRoot: string | null;
  defaultFormat: DownloadFormat;
  defaultQuality: DownloadQuality;
  subtitles: boolean;
}

export interface DownloadItem {
  id: string;
  url: string;
  title: string;
  platform: string;
  thumbnail?: string;
  format: DownloadFormat;
  quality: DownloadQuality;
  outputDir: string;
  isDriveTarget: boolean;
  status: DownloadJobStatus;
  percent: number;
  speed?: string;
  eta?: string;
  filePath?: string;
  fileSizeBytes?: number;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export interface DownloaderStoreState {
  ready: boolean;
  tools: DownloaderToolStatus;
  prefs: DownloaderPrefs;
  jobs: DownloadItem[];
  history: DownloadItem[];
}

const DEFAULT_PREFS: DownloaderPrefs = {
  outputDir: "",
  driveRoot: null,
  defaultFormat: "mp4",
  defaultQuality: "1080",
  subtitles: false
};

const DEFAULT_TOOLS: DownloaderToolStatus = {
  ytDlpAvailable: false,
  ytDlpVersion: null,
  ffmpegAvailable: false,
  binDir: "",
  installing: false
};

let state: DownloaderStoreState = {
  ready: false,
  tools: { ...DEFAULT_TOOLS },
  prefs: { ...DEFAULT_PREFS },
  jobs: [],
  history: []
};

const listeners = new Set<() => void>();
let bootstrapped = false;

function setState(patch: Partial<DownloaderStoreState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function isDrivePath(dir: string): boolean {
  return /drive'ım|my drive|google drive/i.test(dir || "");
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDurationSec(sec?: number): string {
  if (!sec || sec <= 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function handleProgressEvent(evt: DownloadProgressEvent) {
  let completedItem: DownloadItem | null = null;

  const nextJobs = state.jobs.map((job) => {
    if (job.id !== evt.id) return job;
    const updated: DownloadItem = {
      ...job,
      status: evt.status,
      percent: evt.percent,
      speed: evt.speed,
      eta: evt.eta,
      filePath: evt.filePath ?? job.filePath,
      fileSizeBytes: evt.fileSizeBytes ?? job.fileSizeBytes,
      error: evt.error,
      completedAt: evt.status === "completed" ? new Date().toISOString() : job.completedAt
    };
    if (evt.status === "completed") {
      completedItem = updated;
    }
    return updated;
  });

  if (completedItem) {
    const nextHistory = [
      completedItem,
      ...state.history.filter((h) => h.id !== (completedItem as DownloadItem).id)
    ].slice(0, 200);
    setState({ jobs: nextJobs, history: nextHistory });
    void ecosystemServices.storage.write("downloader", "history", nextHistory);
  } else {
    setState({ jobs: nextJobs });
  }
}

async function bootstrap() {
  if (bootstrapped) return;
  bootstrapped = true;

  ecosystemServices.downloader.onProgress(handleProgressEvent);

  const [savedPrefs, savedHistory, tools, driveInfo] = await Promise.all([
    ecosystemServices.storage.read<Partial<DownloaderPrefs>>("downloader", "prefs").catch(() => null),
    ecosystemServices.storage.read<DownloadItem[]>("downloader", "history").catch(() => null),
    ecosystemServices.downloader.checkTools().catch(() => DEFAULT_TOOLS),
    ecosystemServices.db.detectGoogleDrive().catch(() => ({
      found: false,
      rootPath: null,
      suggestedBackupDir: null
    }))
  ]);

  const defaultDriveOutput =
    driveInfo.found && driveInfo.rootPath ? `${driveInfo.rootPath}\\Malik İndirilenler` : "";

  const mergedPrefs: DownloaderPrefs = {
    ...DEFAULT_PREFS,
    ...(savedPrefs || {}),
    driveRoot: driveInfo.found ? driveInfo.rootPath : null,
    outputDir: savedPrefs?.outputDir || defaultDriveOutput
  };

  setState({
    ready: true,
    tools,
    prefs: mergedPrefs,
    history: Array.isArray(savedHistory) ? savedHistory : []
  });
}

export function useDownloaderStore(): DownloaderStoreState {
  if (!bootstrapped) void bootstrap();
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}

export const downloaderActions = {
  async refreshTools() {
    const tools = await ecosystemServices.downloader.checkTools();
    setState({ tools });
    return tools;
  },

  async installTools() {
    setState({ tools: { ...state.tools, installing: true, installMessage: "Kurulum hazırlanıyor..." } });
    const tools = await ecosystemServices.downloader.installTools();
    setState({ tools });
    return tools;
  },

  async updatePrefs(patch: Partial<DownloaderPrefs>) {
    const next = { ...state.prefs, ...patch };
    setState({ prefs: next });
    await ecosystemServices.storage.write("downloader", "prefs", next);
  },

  async startDownload(params: {
    url: string;
    title: string;
    platform: string;
    thumbnail?: string;
    format: DownloadFormat;
    quality: DownloadQuality;
    outputDir: string;
    subtitles?: boolean;
  }) {
    const id = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const item: DownloadItem = {
      id,
      url: params.url,
      title: params.title,
      platform: params.platform,
      thumbnail: params.thumbnail,
      format: params.format,
      quality: params.quality,
      outputDir: params.outputDir,
      isDriveTarget: isDrivePath(params.outputDir),
      status: "queued",
      percent: 0,
      createdAt: new Date().toISOString()
    };

    setState({ jobs: [item, ...state.jobs] });

    const res = await ecosystemServices.downloader.start({
      id,
      url: params.url,
      title: params.title,
      format: params.format,
      quality: params.quality,
      outputDir: params.outputDir,
      subtitles: params.subtitles
    });

    if (!res.ok) {
      setState({
        jobs: state.jobs.map((j) =>
          j.id === id ? { ...j, status: "error", error: res.error || "Başlatılamadı." } : j
        )
      });
    }

    return res;
  },

  async cancelJob(id: string) {
    await ecosystemServices.downloader.cancel(id);
  },

  removeJob(id: string) {
    setState({ jobs: state.jobs.filter((j) => j.id !== id) });
  },

  clearFinishedJobs() {
    setState({
      jobs: state.jobs.filter((j) => j.status === "queued" || j.status === "downloading" || j.status === "processing")
    });
  },

  async removeHistoryItem(id: string) {
    const next = state.history.filter((h) => h.id !== id);
    setState({ history: next });
    await ecosystemServices.storage.write("downloader", "history", next);
  },

  async clearHistory() {
    setState({ history: [] });
    await ecosystemServices.storage.write("downloader", "history", []);
  }
};
