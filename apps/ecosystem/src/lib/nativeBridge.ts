import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { DownloadFormat, DownloadJobStatus, DownloadQuality } from "@malik/shared";

export interface NativeDownloadProgressPayload {
  id: string;
  status: DownloadJobStatus;
  percent: number;
  speed?: string;
  eta?: string;
  error?: string;
}

export interface NativeDownloadResult {
  ok: boolean;
  fileName?: string;
  fileSizeBytes?: number;
  savedLocation?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
}

export interface NativeShellInfo {
  available: boolean;
  nativeShellVersion: number;
}

export interface ApkUpdateProgressPayload {
  phase: "downloading" | "applying";
  percent: number;
}

export interface NativeHttpFetchResult {
  ok: boolean;
  status: number;
  finalUrl?: string;
  contentType?: string;
  body: string;
}

interface NativeDownloaderCapacitorPlugin {
  isAvailable(): Promise<{ available: boolean; nativeShellVersion?: number }>;
  getShellInfo(): Promise<{ available: boolean; nativeShellVersion?: number }>;
  readClipboard(): Promise<{ text?: string }>;
  hapticTap(): Promise<void>;
  consumeSharedUrl(): Promise<{ url?: string }>;
  updateYtDlp(): Promise<{ ok: boolean; status?: string; error?: string }>;
  downloadAndInstallApk(options: { url: string; checksum?: string }): Promise<{ ok: boolean }>;
  downloadToDevice(options: {
    id: string;
    url: string;
    format: DownloadFormat;
    quality: DownloadQuality;
  }): Promise<NativeDownloadResult>;
  httpFetch(options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }): Promise<NativeHttpFetchResult>;
  saveUrlToDevice(options: {
    id: string;
    url: string;
    headers?: Record<string, string>;
    fileName?: string;
    mimeType?: string;
  }): Promise<NativeDownloadResult>;
  cancel(options: { id: string }): Promise<{ ok: boolean }>;
  addListener(
    eventName: "nativeDownloadProgress",
    listenerFunc: (data: NativeDownloadProgressPayload) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "sharedUrlReceived",
    listenerFunc: (data: { url?: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "apkUpdateProgress",
    listenerFunc: (data: ApkUpdateProgressPayload) => void
  ): Promise<PluginListenerHandle>;
}

const NativeDownloader = registerPlugin<NativeDownloaderCapacitorPlugin>("NativeDownloader");

export async function isNativeMobileDownloaderAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await NativeDownloader.isAvailable();
    return Boolean(res?.available);
  } catch {
    return false;
  }
}

export async function getNativeShellInfo(): Promise<NativeShellInfo> {
  if (!Capacitor.isNativePlatform()) {
    return { available: false, nativeShellVersion: 0 };
  }
  try {
    const res = await NativeDownloader.getShellInfo();
    return {
      available: Boolean(res?.available),
      nativeShellVersion: Number(res?.nativeShellVersion || 1)
    };
  } catch {
    try {
      const legacy = await NativeDownloader.isAvailable();
      return {
        available: Boolean(legacy?.available),
        nativeShellVersion: Number(legacy?.nativeShellVersion || 1)
      };
    } catch {
      return { available: false, nativeShellVersion: 0 };
    }
  }
}

export async function readNativeMobileClipboard(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await NativeDownloader.readClipboard();
    return typeof res?.text === "string" ? res.text : "";
  } catch {
    return null;
  }
}

export function triggerNativeHaptic(): void {
  if (!Capacitor.isNativePlatform()) return;
  void NativeDownloader.hapticTap().catch(() => undefined);
}

export async function consumeNativeSharedUrl(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await NativeDownloader.consumeSharedUrl();
    const url = (res?.url || "").trim();
    return /^https?:\/\//i.test(url) ? url : null;
  } catch {
    return null;
  }
}

export function subscribeNativeSharedUrl(handler: (url: string) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  let removed = false;
  let handle: PluginListenerHandle | null = null;
  void NativeDownloader.addListener("sharedUrlReceived", (data) => {
    const url = (data?.url || "").trim();
    if (!removed && /^https?:\/\//i.test(url)) {
      handler(url);
    }
  })
    .then((h) => {
      handle = h;
      if (removed) void h.remove();
    })
    .catch(() => undefined);
  return () => {
    removed = true;
    if (handle) void handle.remove();
  };
}

export async function updateNativeYtDlpSilently(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await NativeDownloader.updateYtDlp();
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function downloadAndInstallNativeApk(
  url: string,
  checksum?: string
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  const res = await NativeDownloader.downloadAndInstallApk({ url, checksum });
  return Boolean(res?.ok);
}

export function subscribeApkUpdateProgress(
  handler: (evt: ApkUpdateProgressPayload) => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  let removed = false;
  let handle: PluginListenerHandle | null = null;
  void NativeDownloader.addListener("apkUpdateProgress", (data) => {
    if (!removed) handler(data);
  })
    .then((h) => {
      handle = h;
      if (removed) void h.remove();
    })
    .catch(() => undefined);
  return () => {
    removed = true;
    if (handle) void handle.remove();
  };
}

export async function runNativeMobileDownloadToDevice(options: {
  id: string;
  url: string;
  format: DownloadFormat;
  quality: DownloadQuality;
}): Promise<NativeDownloadResult> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Yerel Android indirme motoru yalnızca mobil uygulamada çalışır.");
  }
  return NativeDownloader.downloadToDevice(options);
}

export async function nativeHttpFetch(options: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}): Promise<NativeHttpFetchResult> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Yerel HTTP köprüsü yalnızca mobil uygulamada çalışır.");
  }
  return NativeDownloader.httpFetch(options);
}

export async function nativeSaveUrlToDevice(options: {
  id: string;
  url: string;
  headers?: Record<string, string>;
  fileName?: string;
  mimeType?: string;
}): Promise<NativeDownloadResult> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Yerel dosya kaydedici yalnızca mobil uygulamada çalışır.");
  }
  return NativeDownloader.saveUrlToDevice(options);
}

export async function cancelNativeMobileDownload(id: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeDownloader.cancel({ id });
  } catch {
    // Ignore
  }
}

export function subscribeNativeMobileProgress(
  handler: (evt: NativeDownloadProgressPayload) => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  let removed = false;
  let handle: PluginListenerHandle | null = null;
  void NativeDownloader.addListener("nativeDownloadProgress", (data) => {
    if (!removed) handler(data);
  })
    .then((h) => {
      handle = h;
      if (removed) void h.remove();
    })
    .catch(() => undefined);
  return () => {
    removed = true;
    if (handle) void handle.remove();
  };
}
