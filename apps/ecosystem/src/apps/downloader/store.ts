import { useSyncExternalStore } from "react";
import type {
  DownloaderToolStatus,
  DownloadFormat,
  DownloadJobStatus,
  DownloadProgressEvent,
  DownloadQuality
} from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import { normalizeDownloadUrl } from "./detectMedia";
import {
  deleteRemoteDownloadJob,
  subscribeRemoteDownloader,
  updateDesktopWorkerHeartbeat,
  upsertRemoteDownloadJob,
  type DesktopWorkerStatus,
  type RemoteDownloadJob
} from "./remoteQueue";
import {
  cancelNativeMobileDownload,
  isNativeMobileDownloaderAvailable,
  requestMobileDriveAccessToken,
  runNativeMobileDownloadToDrive,
  subscribeNativeMobileProgress,
  updateNativeYtDlpSilently
} from "./nativeBridge";

const EXTRACTOR_FAIL_RE =
  /unable to extract|login required|sign in|not available|rate-limit|cookies|http error 4\d\d|extractor|nsig|sabr|po token|requested format|ffmpeg|postprocess|bot|403|429|timed out|player response|jsinterp/i;

/**
 * Multi-layer Mobile self-heal:
 * 1. Canonical URL (e.g. music.youtube.com -> www.youtube.com/watch?v=ID) + requested format
 * 2. If extractor/YouTube fails -> silently update on-device yt-dlp and retry
 * 3. If MP3 audio conversion still fails -> fallback to native M4A (zero FFmpeg transcoding!)
 */
async function runNativeWithSelfHeal(
  opts: Parameters<typeof runNativeMobileDownloadToDrive>[0]
): ReturnType<typeof runNativeMobileDownloadToDrive> {
  const cleanOpts = { ...opts, url: normalizeDownloadUrl(opts.url) };
  try {
    return await runNativeMobileDownloadToDrive(cleanOpts);
  } catch (firstErr) {
    const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    if (!EXTRACTOR_FAIL_RE.test(msg)) throw firstErr;

    // Layer 2: silently update yt-dlp on device and retry
    const updated = await updateNativeYtDlpSilently();
    if (updated) {
      try {
        return await runNativeMobileDownloadToDrive(cleanOpts);
      } catch (secondErr) {
        // Layer 3: if MP3 audio failed (e.g. FFmpeg/codec error), try native M4A direct audio stream
        if (cleanOpts.format === "mp3") {
          return await runNativeMobileDownloadToDrive({ ...cleanOpts, format: "m4a" });
        }
        throw secondErr;
      }
    }

    // Even if yt-dlp was already latest, still try native M4A fallback for MP3 failures
    if (cleanOpts.format === "mp3") {
      return await runNativeMobileDownloadToDrive({ ...cleanOpts, format: "m4a" });
    }
    throw firstErr;
  }
}

function friendlyDownloadError(raw: unknown, fallback: string): string {
  const msg = raw instanceof Error ? raw.message : "";
  if (/login required|sign in|cookies|rate-limit|confirm you.re not a bot/i.test(msg)) {
    return "Platform bu linkte doğrulama/giriş istedi. Bilgisayarın açıkken denersen PC tarayıcı oturumuyla otomatik indirir.";
  }
  return msg || fallback;
}

export interface DownloaderPrefs {
  outputDir: string;
  driveRoot: string | null;
  videoQuality: "best" | "1080" | "720" | "480";
  audioQuality: "320" | "192" | "128";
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
  subtitles?: boolean;
  status: DownloadJobStatus;
  percent: number;
  speed?: string;
  eta?: string;
  filePath?: string;
  fileSizeBytes?: number;
  driveWebViewLink?: string;
  error?: string;
  requestedBy?: "desktop" | "mobile";
  handledBy?: "desktop" | "mobile";
  createdAt: string;
  completedAt?: string;
}

export interface DownloaderStoreState {
  ready: boolean;
  nativeMobileReady: boolean;
  incomingSharedUrl: string | null;
  tools: DownloaderToolStatus;
  prefs: DownloaderPrefs;
  jobs: DownloadItem[];
  history: DownloadItem[];
  workerStatus: DesktopWorkerStatus | null;
}

const DRIVE_SUBFOLDER_NAME = "İndirilenler";
const VIRTUAL_DRIVE_LABEL = `Google Drive / ${DRIVE_SUBFOLDER_NAME}`;

const DEFAULT_PREFS: DownloaderPrefs = {
  outputDir: "",
  driveRoot: null,
  videoQuality: "1080",
  audioQuality: "192",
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
  nativeMobileReady: false,
  incomingSharedUrl: null,
  tools: { ...DEFAULT_TOOLS },
  prefs: { ...DEFAULT_PREFS },
  jobs: [],
  history: [],
  workerStatus: null
};

const listeners = new Set<() => void>();
let bootstrapped = false;
let cloudSyncCleanup: (() => void) | null = null;
let cloudSyncUid: string | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let currentRuntimeIsDesktop =
  typeof window !== "undefined" && Boolean(window.malikDesktop);

const claimedRemoteJobs = new Set<string>();
const lastFirestoreSyncAt = new Map<string, number>();

function setState(patch: Partial<DownloaderStoreState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function isDrivePath(dir: string): boolean {
  return /drive'ım|my drive|google drive/i.test(dir || "");
}

export function getDriveOpenUrl(title?: string): string {
  const clean = (title || "").trim().slice(0, 64);
  if (!clean) return "https://drive.google.com/drive/my-drive";
  return `https://drive.google.com/drive/search?q=${encodeURIComponent(clean)}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function toRemoteJob(item: DownloadItem): RemoteDownloadJob {
  return {
    id: item.id,
    url: item.url,
    title: item.title,
    platform: item.platform,
    thumbnail: item.thumbnail,
    format: item.format,
    quality: item.quality,
    outputDir: item.outputDir,
    isDriveTarget: true,
    subtitles: item.subtitles,
    status: item.status,
    percent: item.percent,
    speed: item.speed,
    eta: item.eta,
    filePath: item.filePath,
    fileSizeBytes: item.fileSizeBytes,
    driveWebViewLink: item.driveWebViewLink,
    error: item.error,
    requestedBy: item.requestedBy || (currentRuntimeIsDesktop ? "desktop" : "mobile"),
    handledBy: item.handledBy,
    createdAt: item.createdAt,
    updatedAt: new Date().toISOString(),
    completedAt: item.completedAt
  };
}

function syncJobProgressToCloud(item: DownloadItem, force: boolean) {
  const now = Date.now();
  const prev = lastFirestoreSyncAt.get(item.id) || 0;
  if (!force && now - prev < 700) return;
  lastFirestoreSyncAt.set(item.id, now);
  void upsertRemoteDownloadJob(toRemoteJob(item));
}

function handleProgressEvent(evt: DownloadProgressEvent) {
  let updatedItem: DownloadItem | null = null;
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
    updatedItem = updated;
    if (evt.status === "completed") {
      completedItem = updated;
    }
    return updated;
  });

  if (completedItem) {
    const done = completedItem as DownloadItem;
    const nextHistory = [
      done,
      ...state.history.filter((h) => h.id !== done.id)
    ].slice(0, 200);
    setState({ jobs: nextJobs, history: nextHistory });
    void ecosystemServices.storage.write("downloader", "history", nextHistory);
    syncJobProgressToCloud(done, true);
    claimedRemoteJobs.delete(done.id);
    lastFirestoreSyncAt.delete(done.id);
  } else if (updatedItem) {
    const item = updatedItem as DownloadItem;
    const isTerminal = item.status === "error" || item.status === "canceled";
    setState({ jobs: nextJobs });
    syncJobProgressToCloud(item, isTerminal || item.status === "processing");
    if (isTerminal) {
      claimedRemoteJobs.delete(item.id);
      lastFirestoreSyncAt.delete(item.id);
    }
  } else {
    setState({ jobs: nextJobs });
  }
}

async function resolveDesktopDriveDir(): Promise<{ found: boolean; rootPath: string | null; driveDir: string }> {
  const driveInfo = await ecosystemServices.db.detectGoogleDrive().catch(() => ({
    found: false,
    rootPath: null,
    suggestedBackupDir: null
  }));
  const driveDir =
    driveInfo.found && driveInfo.rootPath ? `${driveInfo.rootPath}\\${DRIVE_SUBFOLDER_NAME}` : "";
  return { found: driveInfo.found, rootPath: driveInfo.rootPath, driveDir };
}

async function processMobileQueuedJobOnDesktop(job: RemoteDownloadJob) {
  if (claimedRemoteJobs.has(job.id)) return;
  claimedRemoteJobs.add(job.id);

  // Ensure Drive folder is mounted on Desktop
  let driveDir = state.prefs.outputDir;
  if (!isDrivePath(driveDir)) {
    const drive = await resolveDesktopDriveDir();
    driveDir = drive.driveDir;
    if (drive.found) {
      setState({
        prefs: { ...state.prefs, driveRoot: drive.rootPath, outputDir: driveDir }
      });
    }
  }

  if (!driveDir || !isDrivePath(driveDir)) {
    const failed: DownloadItem = {
      ...job,
      status: "error",
      error: "Bilgisayarda Google Drive (Drive for Desktop) bağlı değil."
    };
    setState({
      jobs: state.jobs.map((j) => (j.id === job.id ? failed : j))
    });
    syncJobProgressToCloud(failed, true);
    claimedRemoteJobs.delete(job.id);
    return;
  }

  // Try to fetch clean title & metadata if mobile sent raw URL
  let title = job.title;
  let platform = job.platform;
  let thumbnail = job.thumbnail;
  if (!title || /^https?:\/\//i.test(title) || title.includes("youtube.com") || title.includes("youtu.be")) {
    const inspected = await ecosystemServices.downloader.inspect(job.url).catch(() => null);
    if (inspected?.ok) {
      if (inspected.title) title = inspected.title;
      if (inspected.platform) platform = inspected.platform;
      if (inspected.thumbnail) thumbnail = inspected.thumbnail;
    }
  }

  const runningItem: DownloadItem = {
    ...job,
    title,
    platform,
    thumbnail,
    outputDir: driveDir,
    isDriveTarget: true,
    status: "downloading",
    percent: Math.max(job.percent || 0, 1),
    speed: "Başlatılıyor..."
  };

  setState({
    jobs: [runningItem, ...state.jobs.filter((j) => j.id !== job.id)]
  });
  syncJobProgressToCloud(runningItem, true);

  const res = await ecosystemServices.downloader.start({
    id: job.id,
    url: job.url,
    title,
    format: job.format,
    quality: job.quality,
    outputDir: driveDir,
    subtitles: job.subtitles
  });

  if (!res.ok) {
    const failed: DownloadItem = {
      ...runningItem,
      status: "error",
      error: res.error || "İndirme masaüstünde başlatılamadı."
    };
    setState({
      jobs: state.jobs.map((j) => (j.id === job.id ? failed : j))
    });
    syncJobProgressToCloud(failed, true);
    claimedRemoteJobs.delete(job.id);
  }
}

async function bootstrap() {
  if (bootstrapped) return;
  bootstrapped = true;

  ecosystemServices.downloader.onProgress(handleProgressEvent);
  subscribeNativeMobileProgress((evt) => {
    handleProgressEvent({
      id: evt.id,
      status: evt.status,
      percent: evt.percent,
      speed: evt.speed,
      eta: evt.eta,
      error: evt.error
    });
  });

  const [savedPrefs, savedHistory, tools, drive, nativeMobileReady] = await Promise.all([
    ecosystemServices.storage.read<Partial<DownloaderPrefs>>("downloader", "prefs").catch(() => null),
    ecosystemServices.storage.read<DownloadItem[]>("downloader", "history").catch(() => null),
    ecosystemServices.downloader.checkTools().catch(() => DEFAULT_TOOLS),
    resolveDesktopDriveDir(),
    isNativeMobileDownloaderAvailable().catch(() => false)
  ]);

  // Drive-only policy: always target Google Drive folder (never random local paths)
  const lockedOutputDir = drive.found ? drive.driveDir : VIRTUAL_DRIVE_LABEL;

  const mergedPrefs: DownloaderPrefs = {
    ...DEFAULT_PREFS,
    ...(savedPrefs || {}),
    driveRoot: drive.found ? drive.rootPath : null,
    outputDir: lockedOutputDir
  };

  setState({
    ready: true,
    nativeMobileReady,
    tools,
    prefs: mergedPrefs,
    history: Array.isArray(savedHistory) ? savedHistory : []
  });
}

/**
 * Starts real-time Firestore sync for the Drive-only download queue.
 * On Desktop, also runs the background worker that picks up mobile requests automatically.
 */
export function startDownloaderCloudSync(uid: string | null, isDesktop: boolean): () => void {
  currentRuntimeIsDesktop = isDesktop;

  if (!uid) {
    if (cloudSyncCleanup) {
      cloudSyncCleanup();
      cloudSyncCleanup = null;
    }
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    cloudSyncUid = null;
    return () => undefined;
  }

  if (cloudSyncUid === uid && cloudSyncCleanup) {
    return cloudSyncCleanup;
  }

  if (cloudSyncCleanup) {
    cloudSyncCleanup();
    cloudSyncCleanup = null;
  }
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  cloudSyncUid = uid;
  void bootstrap();

  if (isDesktop) {
    const pushHeartbeat = async () => {
      const drive = await resolveDesktopDriveDir();
      if (drive.found && state.prefs.outputDir !== drive.driveDir) {
        setState({
          prefs: { ...state.prefs, driveRoot: drive.rootPath, outputDir: drive.driveDir }
        });
      }
      await updateDesktopWorkerHeartbeat({
        driveReady: drive.found,
        driveDir: drive.driveDir || VIRTUAL_DRIVE_LABEL
      });
    };
    void pushHeartbeat();
    heartbeatTimer = setInterval(() => void pushHeartbeat(), 30_000);
  }

  const unsub = subscribeRemoteDownloader(uid, {
    onWorkerStatus(workerStatus) {
      setState({ workerStatus });
    },
    onJobs(remoteJobs) {
      // Refresh shared history whenever a remote job completes
      const hasNewCompleted = remoteJobs.some(
        (rj) => rj.status === "completed" && !state.history.some((h) => h.id === rj.id)
      );
      if (hasNewCompleted) {
        void ecosystemServices.storage
          .read<DownloadItem[]>("downloader", "history")
          .then((savedHistory) => {
            if (Array.isArray(savedHistory)) {
              setState({ history: savedHistory });
            }
          })
          .catch(() => undefined);
      }

      if (isDesktop) {
        // Check for newly queued mobile jobs (only those NOT handled natively by mobile!) or remote cancellations
        for (const rj of remoteJobs) {
          if (
            rj.requestedBy === "mobile" &&
            rj.handledBy !== "mobile" &&
            rj.status === "queued" &&
            !claimedRemoteJobs.has(rj.id)
          ) {
            void processMobileQueuedJobOnDesktop(rj);
          } else if (rj.status === "canceled" && claimedRemoteJobs.has(rj.id)) {
            void ecosystemServices.downloader.cancel(rj.id);
            claimedRemoteJobs.delete(rj.id);
          }
        }

        // Merge remote jobs with any actively running local jobs (keep live local percent & un-echoed local starts)
        const localById = new Map(state.jobs.map((j) => [j.id, j]));
        const remoteIds = new Set(remoteJobs.map((rj) => rj.id));
        const merged: DownloadItem[] = remoteJobs.map((rj) => {
          const local = localById.get(rj.id);
          if (
            local &&
            (local.status === "downloading" || local.status === "processing") &&
            rj.status !== "canceled"
          ) {
            return local;
          }
          return rj;
        });
        for (const local of state.jobs) {
          if (
            !remoteIds.has(local.id) &&
            (local.status === "queued" || local.status === "downloading" || local.status === "processing")
          ) {
            merged.unshift(local);
          }
        }
        setState({ jobs: merged });
      } else {
        // Mobile: merge remote jobs while keeping freshest local live progress & un-echoed local starts
        const localById = new Map(state.jobs.map((j) => [j.id, j]));
        const remoteIds = new Set(remoteJobs.map((rj) => rj.id));
        const merged: DownloadItem[] = remoteJobs.map((rj) => {
          const local = localById.get(rj.id);
          if (
            local &&
            local.handledBy === "mobile" &&
            (local.status === "downloading" || local.status === "processing") &&
            rj.status !== "canceled" &&
            rj.status !== "completed" &&
            rj.status !== "error"
          ) {
            return local.percent >= rj.percent ? local : rj;
          }
          return rj;
        });
        for (const local of state.jobs) {
          if (
            !remoteIds.has(local.id) &&
            (local.status === "queued" || local.status === "downloading" || local.status === "processing")
          ) {
            merged.unshift(local);
          }
        }
        setState({ jobs: merged });
      }
    }
  });

  const cleanup = () => {
    unsub();
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (cloudSyncUid === uid) {
      cloudSyncUid = null;
      cloudSyncCleanup = null;
    }
  };

  cloudSyncCleanup = cleanup;
  return cleanup;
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
  setIncomingSharedUrl(url: string | null) {
    setState({ incomingSharedUrl: url });
  },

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
    outputDir?: string;
    subtitles?: boolean;
    isDesktop?: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    const isDesktop = params.isDesktop ?? currentRuntimeIsDesktop;
    const normalizedUrl = params.url.trim();
    const duplicate = state.jobs.find(
      (j) =>
        j.url.trim() === normalizedUrl &&
        j.format === params.format &&
        (j.status === "queued" || j.status === "downloading" || j.status === "processing")
    );
    if (duplicate) {
      return { ok: false, error: "Bu bağlantı zaten aktif kuyrukta." };
    }
    const id = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // Mobile path: ALWAYS runs natively on-device (PC-free!) -> uploads directly to Google Drive -> deletes temp cache
    if (!isDesktop) {
      if (!state.nativeMobileReady) {
        const availableNow = await isNativeMobileDownloaderAvailable();
        if (availableNow) {
          setState({ nativeMobileReady: true });
        } else {
          return {
            ok: false,
            error: "Android yerel indirme motoru bulunamadı. Güncel APK kurulu olduğundan emin ol."
          };
        }
      }

      let accessToken = "";
      try {
        accessToken = await requestMobileDriveAccessToken();
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Google Drive erişim izni alınamadı."
        };
      }

      const item: DownloadItem = {
        id,
        url: params.url,
        title: params.title,
        platform: params.platform,
        thumbnail: params.thumbnail,
        format: params.format,
        quality: params.quality,
        outputDir: VIRTUAL_DRIVE_LABEL,
        isDriveTarget: true,
        subtitles: params.subtitles,
        status: "downloading",
        percent: 2,
        speed: "Telefonda başlatılıyor...",
        requestedBy: "mobile",
        handledBy: "mobile",
        createdAt: new Date().toISOString()
      };

      setState({ jobs: [item, ...state.jobs] });
      void upsertRemoteDownloadJob(toRemoteJob(item));

      void runNativeWithSelfHeal({
        id,
        url: params.url,
        format: params.format,
        quality: params.quality,
        subtitles: params.subtitles,
        accessToken,
        folderName: DRIVE_SUBFOLDER_NAME
      })
        .then((result) => {
          const existing = state.jobs.find((j) => j.id === id) || item;
          const done: DownloadItem = {
            ...existing,
            title: result.fileName ? result.fileName.replace(/\.[^/.]+$/, "") : existing.title,
            fileSizeBytes: result.fileSizeBytes ?? existing.fileSizeBytes,
            driveWebViewLink: result.driveWebViewLink || existing.driveWebViewLink,
            status: "completed",
            percent: 100,
            completedAt: new Date().toISOString()
          };
          const nextJobs = state.jobs.map((j) => (j.id === id ? done : j));
          const nextHistory = [done, ...state.history.filter((h) => h.id !== id)].slice(0, 200);
          setState({ jobs: nextJobs, history: nextHistory });
          void ecosystemServices.storage.write("downloader", "history", nextHistory);
          syncJobProgressToCloud(done, true);
        })
        .catch((err) => {
          const existing = state.jobs.find((j) => j.id === id) || item;
          if (existing.status === "canceled") return;

          // Layer 4: If on-device mobile engine fails and PC Desktop worker is online,
          // seamlessly hand off the job to PC (which has browser cookies + full ffmpeg) -> same Google Drive!
          const desktopOnline =
            Boolean(state.workerStatus?.driveReady) &&
            Date.now() - (state.workerStatus?.desktopOnlineAt ?? 0) < 90_000;
          if (desktopOnline) {
            const handedOff: DownloadItem = {
              ...existing,
              url: normalizeDownloadUrl(existing.url),
              status: "queued",
              percent: 5,
              speed: "PC motoruna aktarıldı...",
              handledBy: "desktop",
              error: undefined
            };
            setState({
              jobs: state.jobs.map((j) => (j.id === id ? handedOff : j))
            });
            syncJobProgressToCloud(handedOff, true);
            return;
          }

          const failed: DownloadItem = {
            ...existing,
            status: "error",
            error: friendlyDownloadError(err, "Telefonda indirme başarısız.")
          };
          setState({
            jobs: state.jobs.map((j) => (j.id === id ? failed : j))
          });
          syncJobProgressToCloud(failed, true);
        });

      return { ok: true };
    }

    // Desktop path: strictly Google Drive only
    let driveDir = state.prefs.outputDir;
    if (!isDrivePath(driveDir) || driveDir === VIRTUAL_DRIVE_LABEL) {
      const drive = await resolveDesktopDriveDir();
      driveDir = drive.driveDir;
      if (drive.found) {
        setState({
          prefs: { ...state.prefs, driveRoot: drive.rootPath, outputDir: driveDir }
        });
      }
    }

    if (!driveDir || !isDrivePath(driveDir) || driveDir === VIRTUAL_DRIVE_LABEL) {
      return {
        ok: false,
        error: "Google Drive (Drive for Desktop) bulunamadı. İndirmeler yalnızca Google Drive'a kaydedilir."
      };
    }

    const item: DownloadItem = {
      id,
      url: params.url,
      title: params.title,
      platform: params.platform,
      thumbnail: params.thumbnail,
      format: params.format,
      quality: params.quality,
      outputDir: driveDir,
      isDriveTarget: true,
      subtitles: params.subtitles,
      status: "queued",
      percent: 0,
      requestedBy: "desktop",
      createdAt: new Date().toISOString()
    };

    setState({ jobs: [item, ...state.jobs] });
    void upsertRemoteDownloadJob(toRemoteJob(item));

    const res = await ecosystemServices.downloader.start({
      id,
      url: params.url,
      title: params.title,
      format: params.format,
      quality: params.quality,
      outputDir: driveDir,
      subtitles: params.subtitles
    });

    if (!res.ok) {
      const failed: DownloadItem = {
        ...item,
        status: "error",
        error: res.error || "Başlatılamadı."
      };
      setState({
        jobs: state.jobs.map((j) => (j.id === id ? failed : j))
      });
      syncJobProgressToCloud(failed, true);
    }

    return res;
  },

  async cancelJob(id: string) {
    const target = state.jobs.find((j) => j.id === id);
    if (currentRuntimeIsDesktop) {
      await ecosystemServices.downloader.cancel(id);
    } else if (state.nativeMobileReady) {
      await cancelNativeMobileDownload(id);
    }
    if (target) {
      const canceled: DownloadItem = { ...target, status: "canceled" };
      setState({
        jobs: state.jobs.map((j) => (j.id === id ? canceled : j))
      });
      void upsertRemoteDownloadJob(toRemoteJob(canceled));
    }
  },

  removeJob(id: string) {
    setState({ jobs: state.jobs.filter((j) => j.id !== id) });
    void deleteRemoteDownloadJob(id);
  },

  clearFinishedJobs() {
    const finished = state.jobs.filter(
      (j) => j.status !== "queued" && j.status !== "downloading" && j.status !== "processing"
    );
    setState({
      jobs: state.jobs.filter(
        (j) => j.status === "queued" || j.status === "downloading" || j.status === "processing"
      )
    });
    for (const j of finished) {
      void deleteRemoteDownloadJob(j.id);
    }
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
