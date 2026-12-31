import {
  idbDeleteAppData,
  idbGetPref,
  idbListAppData,
  idbReadAppData,
  idbSetPref,
  idbWriteAppData
} from "../idbStorage";
import { PREF_DEVICE_ID, PREF_TIMESTAMPS } from "./types";

let localDeviceId = "";

export function getCachedDeviceId(): string {
  return localDeviceId;
}

// Low-level local cache helpers (bypassing cloudSync push to avoid echo loops)
export async function localGetPref<T = unknown>(key: string): Promise<T | null> {
  if (window.malikDesktop?.db) {
    return window.malikDesktop.db.getPref<T>(key);
  }
  return idbGetPref<T>(key);
}

export async function localSetPref(key: string, value: unknown): Promise<void> {
  if (window.malikDesktop?.db) {
    await window.malikDesktop.db.setPref(key, value);
    return;
  }
  await idbSetPref(key, value);
}

export async function localReadAppData<T = unknown>(appId: string, key: string): Promise<T | null> {
  if (window.malikDesktop?.storage) {
    return window.malikDesktop.storage.read<T>(appId, key);
  }
  return idbReadAppData<T>(appId, key);
}

export async function localWriteAppData(
  appId: string,
  key: string,
  data: unknown,
  updatedAtIso?: string
): Promise<void> {
  if (window.malikDesktop?.storage) {
    await window.malikDesktop.storage.write(appId, key, data);
    return;
  }
  await idbWriteAppData(appId, key, data, updatedAtIso);
}

export async function localDeleteAppData(appId: string, key: string): Promise<void> {
  const desktopStorage = window.malikDesktop?.storage as
    | { delete?: (a: string, k: string) => Promise<unknown> }
    | undefined;
  if (typeof desktopStorage?.delete === "function") {
    await desktopStorage.delete(appId, key);
    return;
  }
  await idbDeleteAppData(appId, key);
}

export async function localListAppData(appId: string) {
  if (window.malikDesktop?.storage) {
    return window.malikDesktop.storage.list(appId);
  }
  return idbListAppData(appId);
}

export async function readPrefTimestamps(): Promise<Record<string, number>> {
  const saved = await localGetPref<Record<string, number>>(PREF_TIMESTAMPS);
  return saved && typeof saved === "object" ? { ...saved } : {};
}

export async function recordPrefTimestamp(key: string, ts: number): Promise<void> {
  const map = await readPrefTimestamps();
  map[key] = ts;
  await localSetPref(PREF_TIMESTAMPS, map);
}

export async function ensureDeviceId(): Promise<string> {
  if (localDeviceId) return localDeviceId;
  const saved = await localGetPref<string>(PREF_DEVICE_ID);
  if (saved && typeof saved === "string") {
    localDeviceId = saved;
    return saved;
  }
  const generated =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  localDeviceId = generated;
  await localSetPref(PREF_DEVICE_ID, generated);
  return generated;
}
