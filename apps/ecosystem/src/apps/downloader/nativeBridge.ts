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
  ): Promise<{ remove: () => Promise<void> }>;
}

function getNativePlugin(): NativeDownloaderCapacitorPlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { NativeDownloader?: NativeDownloaderCapacitorPlugin };
    };
  }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.NativeDownloader ?? null;
}

export async function isNativeMobileDownloaderAvailable(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.isAvailable();
    return Boolean(res?.available);
  } catch {
    return false;
  }
}

export async function requestMobileDriveAccessToken(): Promise<string> {
  const plugin = getNativePlugin();
  if (!plugin) throw new Error("Yerel Android indirme motoru bulunamadı.");
  const res = await plugin.requestDriveToken();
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
  const plugin = getNativePlugin();
  if (!plugin) throw new Error("Yerel Android indirme motoru bulunamadı.");
  return plugin.downloadToDrive(options);
}

export async function cancelNativeMobileDownload(id: string): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  try {
    await plugin.cancel({ id });
  } catch {
    // Ignore
  }
}

export function subscribeNativeMobileProgress(
  handler: (evt: NativeDownloadProgressPayload) => void
): () => void {
  const plugin = getNativePlugin();
  if (!plugin) return () => undefined;
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void plugin
    .addListener("nativeDownloadProgress", (data) => {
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
