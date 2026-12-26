/**
 * Core contracts shared across all Ecosystem apps, the Web/React shell,
 * and the Electron desktop host (IPC storage, native dialogs, polyglot engines).
 */

export interface StorageEntryMeta {
  key: string;
  updatedAt: string;
  sizeBytes: number;
}

export interface EngineCallRequest {
  engine: string;
  action: string;
  payload?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface EngineCallResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  durationMs?: number;
}

export interface EngineHealth {
  pythonAvailable: boolean;
  pythonCommand: string | null;
  uvAvailable: boolean;
}

export type MacroTriggerMode = "toggle" | "hold";

export interface MacroChannelConfig {
  enabled: boolean;
  mode: MacroTriggerMode;
  toggleKey: string;
  vKey: number;
  minCps: number;
  maxCps: number;
}

export interface MouseMacroConfig {
  left: MacroChannelConfig;
  right: MacroChannelConfig;
  beepEnabled: boolean;
}

export interface MouseMacroStatus {
  running: boolean;
  leftActive: boolean;
  rightActive: boolean;
  config: MouseMacroConfig;
  error?: string;
}

export type DownloadFormat = "mp4" | "mp3" | "m4a" | "direct";
export type DownloadQuality = "best" | "1080" | "720" | "480" | "320" | "192" | "128";
export type DownloadJobStatus = "queued" | "downloading" | "processing" | "completed" | "error" | "canceled";

export interface DownloaderToolStatus {
  ytDlpAvailable: boolean;
  ytDlpVersion: string | null;
  ffmpegAvailable: boolean;
  binDir: string;
  installing: boolean;
  installMessage?: string;
}

export interface MediaInspectResult {
  ok: boolean;
  url: string;
  title?: string;
  uploader?: string;
  durationSec?: number;
  thumbnail?: string;
  platform?: string;
  isDirectFile?: boolean;
  mediaKind?: "video" | "audio" | "image" | "file";
  directUrl?: string;
  photos?: string[];
  fileSizeBytes?: number;
  error?: string;
}

export interface DownloadJobRequest {
  id: string;
  url: string;
  title?: string;
  format: DownloadFormat;
  quality: DownloadQuality;
  outputDir: string;
  subtitles?: boolean;
}

export interface DownloadProgressEvent {
  id: string;
  status: DownloadJobStatus;
  percent: number;
  speed?: string;
  eta?: string;
  filePath?: string;
  fileSizeBytes?: number;
  error?: string;
}

export interface LocalDropItem {
  id: string;
  kind: "file" | "text";
  direction: "pc_to_device" | "device_to_pc";
  name: string;
  sizeBytes?: number;
  mimeType?: string;
  text?: string;
  filePath?: string;
  createdAt: string;
  fromDevice?: string;
}

export interface LocalDropStatus {
  running: boolean;
  port: number;
  ip: string | null;
  ips: string[];
  url: string | null;
  pin: string;
  receiveDir: string;
  items: LocalDropItem[];
  connectedClients: number;
  error?: string;
}
