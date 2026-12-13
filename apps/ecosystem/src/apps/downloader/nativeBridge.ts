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
  driveFileId?: string;
  driveWebViewLink?: string;
}

interface NativeDownloaderCapacitorPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  requestDriveToken(): Promise<{ accessToken: string }>;
  downloadToDrive(options: {
    id: string;
    url: string;
    format: DownloadFormat;
    quality: DownloadQuality;
    subtitles?: boolean;
    accessToken: string;
    folderName: string;
  }): Promise<NativeDownloadResult>;
  cancel(options: { id: string }): Promise<{ ok: boolean }>;
  addListener(
    eventName: "nativeDownloadProgress",
    listenerFunc: (data: NativeDownloadProgressPayload) => void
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

export async function requestMobileDriveAccessToken(): Promise<string> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Yerel Android indirme motoru yalnızca mobil uygulamada çalışır.");
  }
  const res = await NativeDownloader.requestDriveToken();
  if (!res?.accessToken) throw new Error("Google Drive erişim izni alınamadı.");
  return res.accessToken;
}

export async function runNativeMobileDownloadToDrive(options: {
  id: string;
  url: string;
  format: DownloadFormat;
  quality: DownloadQuality;
  subtitles?: boolean;
  accessToken: string;
  folderName: string;
}): Promise<NativeDownloadResult> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Yerel Android indirme motoru yalnızca mobil uygulamada çalışır.");
  }
  return NativeDownloader.downloadToDrive(options);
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
