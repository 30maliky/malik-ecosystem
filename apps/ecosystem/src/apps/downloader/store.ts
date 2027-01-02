import { useSyncExternalStore } from "react";
import {
  resolveSocialMedia,
  type DownloaderToolStatus,
  type DownloadFormat,
  type DownloadJobStatus,
  type DownloadProgressEvent,
  type DownloadQuality
} from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import { normalizeDownloadUrl } from "./detectMedia";
import {
  deleteRemoteDownloadJob,
  subscribeRemoteDownloader,
  upsertRemoteDownloadJob,
  type DesktopWorkerStatus,
  type RemoteDownloadJob
} from "./remoteQueue";
import {
  cancelNativeMobileDownload,
  isNativeMobileDownloaderAvailable,
  nativeHttpFetch,
  nativeSaveUrlToDevice,
  runNativeMobileDownloadToDevice,
  subscribeNativeMobileProgress,
  updateNativeYtDlpSilently
} from "./nativeBridge";

const EXTRACTOR_FAIL_RE =
  /unable to extract|login required|sign in|not available|rate-limit|cookies|http error 4\d\d|extractor|nsig|sabr|po token|requested format|ffmpeg|postprocess|bot|403|429|timed out|player response|jsinterp/i;

async function tryMobileSocialPhotoFallback(
  id: string,
  rawUrl: string
): Promise<ReturnType<typeof nativeSaveUrlToDevice> | null> {
  const resolved = await resolveSocialMedia(rawUrl, nativeHttpFetch);
  if (!resolved) return null;

  // Multi-photo carousel support (X / Instagram / Reddit galleries)
  if (resolved.mediaKind === "image" && resolved.photos && resolved.photos.length > 1) {
    let lastResult: Awaited<ReturnType<typeof nativeSaveUrlToDevice>> | null = null;
    for (let i = 0; i < resolved.photos.length; i += 1) {
      const photoUrl = resolved.photos[i]!;
      const res = await nativeSaveUrlToDevice({
        id: i === 0 ? id : `${id}_p${i + 1}`,
        url: photoUrl,
        fileName: `${resolved.title}_${i + 1}`,
        mimeType: resolved.mimeType || "image/jpeg"
      });
      if (res.ok) lastResult = res;
    }
    return lastResult;
  }

  return nativeSaveUrlToDevice({
    id,
    url: resolved.directUrl,
    fileName: resolved.title,
    mimeType: resolved.mimeType || (resolved.mediaKind === "video" ? "video/mp4" : "image/jpeg")
  });
}

const activeSelfHealIds = new Set<string>();

/**
 * Multi-layer Mobile self-heal:
 * 1. Fast-path for Instagram /p/, X /status/, and Reddit /comments/ via Shared Multi-Tier Resolver
 *    (avoids yt-dlp English "no video" errors and downloads full uncropped photos/carousels directly!)
 * 2. Canonical URL (e.g. music.youtube.com -> www.youtube.com/watch?v=ID) + requested format via yt-dlp
 * 3. If yt-dlp still fails on social posts -> Shared Multi-Tier Resolver fallback
 * 4. If extractor/YouTube fails -> silently update on-device yt-dlp and retry
 * 5. If MP3 audio conversion still fails -> fallback to native M4A (zero FFmpeg transcoding!)
 */
function inferDirectMimeType(url: string): string {
  try {
    const parsed = new URL(url);
    const fmt = (parsed.searchParams.get("format") || "").toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (fmt === "png" || path.endsWith(".png")) return "image/png";
    if (fmt === "webp" || path.endsWith(".webp")) return "image/webp";
    if (fmt === "gif" || path.endsWith(".gif")) return "image/gif";
    if (path.endsWith(".mp4")) return "video/mp4";
    if (path.endsWith(".mp3")) return "audio/mpeg";
    if (path.endsWith(".m4a")) return "audio/mp4";
  } catch {
    // ignore
  }
  return "image/jpeg";
}

function buildDirectDownloadHeaders(url: string): Record<string, string> {
  return {
    "User-Agent":
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    ...(url.includes("instagram") || url.includes("fbcdn.net")
      ? { Referer: "https://www.instagram.com/" }
      : url.includes("twimg.com")
        ? { Referer: "https://x.com/" }
        : {})
  };
}

async function runNativeWithSelfHeal(
  opts: Parameters<typeof runNativeMobileDownloadToDevice>[0] & { title?: string }
): ReturnType<typeof runNativeMobileDownloadToDevice> {
  const cleanOpts = { ...opts, url: normalizeDownloadUrl(opts.url) };
  activeSelfHealIds.add(cleanOpts.id);
  try {
    // Layer -1 (Direct image/media URL): save directly via native HTTP stream (never route raw CDN images through yt-dlp!)
    if (cleanOpts.format === "direct") {
      return await nativeSaveUrlToDevice({
        id: cleanOpts.id,
        url: cleanOpts.url,
        fileName: cleanOpts.title || "medya",
        mimeType: inferDirectMimeType(cleanOpts.url),
        headers: buildDirectDownloadHeaders(cleanOpts.url)
      });
    }

    // Layer 0 (Fast-path): Instagram /p/, X /status/, Reddit /comments/ -> resolve before yt-dlp
    if (
      cleanOpts.format !== "mp3" &&
      cleanOpts.format !== "m4a" &&
      /instagram\.com\/p\/|x\.com\/[^/]+\/status\/|twitter\.com\/[^/]+\/status\/|reddit\.com\/.*\/comments\//i.test(
        cleanOpts.url
      )
    ) {
      try {
        const fastRes = await tryMobileSocialPhotoFallback(cleanOpts.id, cleanOpts.url);
        if (fastRes?.ok) return fastRes;
      } catch {
        // Fall through to yt-dlp
      }
    }

    try {
      return await runNativeMobileDownloadToDevice(cleanOpts);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);

      // Layer 1.5: X / Instagram / Reddit multi-tier fallback via Shared Media Resolver
      if (
        /no video could be found|there is no video|instagram\.com\/|x\.com\/|twitter\.com\/|reddit\.com\//i.test(
          `${msg} ${cleanOpts.url}`
        )
      ) {
        const photoRes = await tryMobileSocialPhotoFallback(cleanOpts.id, cleanOpts.url);
        if (photoRes?.ok) return photoRes;
      }

    if (!EXTRACTOR_FAIL_RE.test(msg)) throw firstErr;

    // Layer 2: silently update yt-dlp on device and retry
    const updated = await updateNativeYtDlpSilently();
    if (updated) {
      try {
        return await runNativeMobileDownloadToDevice(cleanOpts);
      } catch (secondErr) {
        // Layer 3: if MP3 audio failed (e.g. FFmpeg/codec error), try native M4A direct audio stream
        if (cleanOpts.format === "mp3") {
          return await runNativeMobileDownloadToDevice({ ...cleanOpts, format: "m4a" });
        }
        throw secondErr;
      }
    }

    // Even if yt-dlp was already latest, still try native M4A fallback for MP3 failures
    if (cleanOpts.format === "mp3") {
      return await runNativeMobileDownloadToDevice({ ...cleanOpts, format: "m4a" });
    }
    throw firstErr;
    }
  } finally {
    activeSelfHealIds.delete(cleanOpts.id);
  }
}

function friendlyDownloadError(raw: unknown, fallback: string): string {
  const msg = raw instanceof Error ? raw.message : "";
  if (/no video could be found|there is no video/i.test(msg)) {
    return "Bu gönderide indirilebilir video bulunamadı. Fotoğraf gönderisi özel/gizli hesapta olabilir.";
  }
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

const DEFAULT_PREFS: DownloaderPrefs = {
  outputDir: "",
  driveRoot: null,
  videoQuality: "best",
  audioQuality: "320",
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
let currentRuntimeIsDesktop =
  typeof window !== "undefined" && Boolean(window.malikDesktop);

const claimedRemoteJobs = new Set<string>();
const lastFirestoreSyncAt = new Map<string, number>();

function setState(patch: Partial<DownloaderStoreState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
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
    isDriveTarget: false,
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
  // Suppress intermediate error events while multi-tier self-heal is still trying fallbacks
  if (evt.status === "error" && activeSelfHealIds.has(evt.id)) {
    return;
  }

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
    if (claimedRemoteJobs.has(done.id)) {
      syncJobProgressToCloud(done, true);
      claimedRemoteJobs.delete(done.id);
    }
    lastFirestoreSyncAt.delete(done.id);
  } else if (updatedItem) {
    const item = updatedItem as DownloadItem;
    const isTerminal = item.status === "error" || item.status === "canceled";
    setState({ jobs: nextJobs });
    if (claimedRemoteJobs.has(item.id)) {
      syncJobProgressToCloud(item, isTerminal || item.status === "processing");
      if (isTerminal) {
        claimedRemoteJobs.delete(item.id);
      }
    }
    if (isTerminal) {
      lastFirestoreSyncAt.delete(item.id);
    }
  } else {
    setState({ jobs: nextJobs });
  }
}

async function processMobileQueuedJobOnDesktop(job: RemoteDownloadJob) {
  if (claimedRemoteJobs.has(job.id)) return;
  claimedRemoteJobs.add(job.id);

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
    outputDir: "",
    isDriveTarget: false,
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
    outputDir: "",
    subtitles: false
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

  const [savedPrefs, tools, nativeMobileReady] = await Promise.all([
    ecosystemServices.storage.read<Partial<DownloaderPrefs>>("downloader", "prefs").catch(() => null),
    ecosystemServices.downloader.checkTools().catch(() => DEFAULT_TOOLS),
    isNativeMobileDownloaderAvailable().catch(() => false)
  ]);

  const mergedPrefs: DownloaderPrefs = {
    ...DEFAULT_PREFS,
    ...(savedPrefs || {}),
    driveRoot: null,
    outputDir: ""
  };

  const savedHistory = await ecosystemServices.storage
    .read<DownloadItem[]>("downloader", "history")
    .catch(() => null);

  setState({
    ready: true,
    nativeMobileReady,
    tools,
    prefs: mergedPrefs,
    history: Array.isArray(savedHistory) ? savedHistory.slice(0, 60) : []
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

  cloudSyncUid = uid;
  void bootstrap();

  const unsub = subscribeRemoteDownloader(uid, {
    onWorkerStatus(workerStatus) {
      setState({ workerStatus });
    },
    onJobs(remoteJobs) {
      // Prune orphaned/stale remote queue docs (e.g. legacy mobile-local jobs stuck at %2)
      const now = Date.now();
      const STALE_ACTIVE_MS = 10 * 60_000;
      const STALE_DONE_MS = 2 * 60_000;
      const activeRemoteJobs: RemoteDownloadJob[] = [];

      for (const rj of remoteJobs) {
        const ts = Date.parse(rj.updatedAt || rj.createdAt || "") || 0;
        const ageMs = ts > 0 ? now - ts : STALE_ACTIVE_MS + 1;
        const isMobileLocal = rj.handledBy === "mobile";
        const isActiveStatus =
          rj.status === "queued" || rj.status === "downloading" || rj.status === "processing";
        const isDoneStatus = rj.status === "completed" || rj.status === "canceled";

        // Native on-device mobile downloads never belong in cross-device Firestore queue;
        // also auto-clean any abandoned active jobs (>10 min) or old finished docs (>2 min).
        if (isMobileLocal || (isActiveStatus && ageMs > STALE_ACTIVE_MS) || (isDoneStatus && ageMs > STALE_DONE_MS)) {
          void deleteRemoteDownloadJob(rj.id);
          continue;
        }
        activeRemoteJobs.push(rj);
      }

      // Refresh shared history whenever a remote job completes
      const hasNewCompleted = activeRemoteJobs.some(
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
        for (const rj of activeRemoteJobs) {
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
        const remoteIds = new Set(activeRemoteJobs.map((rj) => rj.id));
        const merged: DownloadItem[] = activeRemoteJobs.map((rj) => {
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
            (local.status === "queued" || local.status === "downloading" || local.status === "processing" || local.status === "error")
          ) {
            merged.unshift(local);
          }
        }
        setState({ jobs: merged });
      } else {
        // Mobile: merge remote jobs while keeping freshest local live progress & un-echoed local starts
        const localById = new Map(state.jobs.map((j) => [j.id, j]));
        const remoteIds = new Set(activeRemoteJobs.map((rj) => rj.id));
        const merged: DownloadItem[] = activeRemoteJobs.map((rj) => {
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
            (local.status === "queued" || local.status === "downloading" || local.status === "processing" || local.status === "error")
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

    // Mobile path: ALWAYS runs natively on-device -> saves directly to Android Gallery / Music / Downloads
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

      const item: DownloadItem = {
        id,
        url: params.url,
        title: params.title,
        platform: params.platform,
        thumbnail: params.thumbnail,
        format: params.format,
        quality: params.quality,
        outputDir: "Galeri & İndirilenler",
        isDriveTarget: false,
        subtitles: false,
        status: "downloading",
        percent: 2,
        speed: "Telefonda başlatılıyor...",
        requestedBy: "mobile",
        handledBy: "mobile",
        createdAt: new Date().toISOString()
      };

      setState({ jobs: [item, ...state.jobs] });

      void runNativeWithSelfHeal({
        id,
        url: params.url,
        title: params.title,
        format: params.format,
        quality: params.quality
      })
        .then((result) => {
          activeSelfHealIds.delete(id);
          const existing = state.jobs.find((j) => j.id === id) || item;
          const done: DownloadItem = {
            ...existing,
            title: result.fileName ? result.fileName.replace(/\.[^/.]+$/, "") : existing.title,
            fileSizeBytes: result.fileSizeBytes ?? existing.fileSizeBytes,
            outputDir: result.savedLocation || "Galeri & İndirilenler",
            status: "completed",
            percent: 100,
            speed: undefined,
            eta: undefined,
            error: undefined,
            completedAt: new Date().toISOString()
          };
          const nextHistory = [done, ...state.history.filter((h) => h.id !== done.id)].slice(0, 200);
          setState({
            jobs: state.jobs.map((j) => (j.id === id ? done : j)),
            history: nextHistory
          });
          void ecosystemServices.storage.write("downloader", "history", nextHistory);
          lastFirestoreSyncAt.delete(id);
        })
        .catch((err) => {
          activeSelfHealIds.delete(id);
          const existing = state.jobs.find((j) => j.id === id) || item;
          if (existing.status === "canceled") return;
          const failed: DownloadItem = {
            ...existing,
            status: "error",
            error: friendlyDownloadError(err, "Telefonda indirme başarısız.")
          };
          setState({
            jobs: state.jobs.map((j) => (j.id === id ? failed : j))
          });
          lastFirestoreSyncAt.delete(id);
        });

      return { ok: true };
    }

    // Desktop path: saves directly to the user's Downloads (İndirilenler) folder
    const item: DownloadItem = {
      id,
      url: params.url,
      title: params.title,
      platform: params.platform,
      thumbnail: params.thumbnail,
      format: params.format,
      quality: params.quality,
      outputDir: "İndirilenler",
      isDriveTarget: false,
      subtitles: false,
      status: "queued",
      percent: 0,
      requestedBy: "desktop",
      createdAt: new Date().toISOString()
    };

    setState({ jobs: [item, ...state.jobs] });

    const res = await ecosystemServices.downloader.start({
      id,
      url: params.url,
      title: params.title,
      format: params.format,
      quality: params.quality,
      outputDir: "",
      subtitles: false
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
    claimedRemoteJobs.delete(id);
    lastFirestoreSyncAt.delete(id);
    if (target) {
      setState({
        jobs: state.jobs.filter((j) => j.id !== id)
      });
      void deleteRemoteDownloadJob(id);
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
