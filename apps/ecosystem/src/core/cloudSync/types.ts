export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export type CloudSyncStatus =
  | "unconfigured"
  | "signed_out"
  | "connecting"
  | "syncing"
  | "synced"
  | "error";

export interface CloudSyncState {
  authReady: boolean;
  configured: boolean;
  configSource: "env" | "local" | "none";
  projectId: string | null;
  status: CloudSyncStatus;
  userEmail: string | null;
  userName: string | null;
  userPhotoUrl: string | null;
  userUid: string | null;
  lastSyncedAt: string | null;
  syncedCount: number;
  error: string | null;
}

export interface PendingHubWrite {
  appId: string;
  key: string;
  data?: unknown;
  deleted?: boolean;
  updatedAt: number;
}

export interface HubCloudDoc {
  hub?: string;
  entries?: Record<string, unknown>;
  entryTimestamps?: Record<string, number>;
  updatedAt?: number;
  updatedAtIso?: string;
  deviceId?: string;
}

export interface SettingsCloudDoc {
  preferences?: Record<string, unknown>;
  timestamps?: Record<string, number>;
  updatedAt?: number;
  updatedAtIso?: string;
  deviceId?: string;
}

export const FIREBASE_APP_NAME = "malik-ecosystem";

export const SYNCABLE_PREFS = new Set(["theme", "custom-shortcuts", "farsca-gemini-key"]);

export const PREF_FIREBASE_CONFIG = "firebase-config";
export const PREF_DEVICE_ID = "cloud-sync-device-id";
export const PREF_TIMESTAMPS = "cloud-pref-timestamps";
export const PREF_PENDING_HUB_WRITES = "cloud-pending-hub-writes";
export const PREF_PENDING_PREF_WRITES = "cloud-pending-pref-writes";
export const PREF_DELETE_TOMBSTONES = "cloud-delete-tombstones";

export const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function isLocalOnlyCacheKey(key: string): boolean {
  return (
    key.includes("_cache_v") ||
    key.startsWith("catalogue_cache") ||
    key.startsWith("curriculum_cache")
  );
}
