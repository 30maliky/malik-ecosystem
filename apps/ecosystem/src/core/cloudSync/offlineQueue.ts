import { localGetPref, localSetPref } from "./localBridge";
import {
  isLocalOnlyCacheKey,
  PREF_DELETE_TOMBSTONES,
  PREF_PENDING_HUB_WRITES,
  PREF_PENDING_PREF_WRITES,
  type PendingHubWrite,
  SYNCABLE_PREFS,
  TOMBSTONE_TTL_MS
} from "./types";

let offlineStateHydrated = false;

export const pendingHubWrites = new Map<string, PendingHubWrite>();
export const pendingPrefWrites = new Map<string, { value: unknown; updatedAt: number }>();
export const deleteTombstones = new Map<string, number>();

export function persistPendingHubWrites(): void {
  const payload = Object.fromEntries(pendingHubWrites.entries());
  void localSetPref(PREF_PENDING_HUB_WRITES, payload).catch(() => undefined);
}

export function persistPendingPrefWrites(): void {
  const payload = Object.fromEntries(pendingPrefWrites.entries());
  void localSetPref(PREF_PENDING_PREF_WRITES, payload).catch(() => undefined);
}

export function persistDeleteTombstones(): void {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  for (const [k, ts] of deleteTombstones.entries()) {
    if (ts < cutoff) deleteTombstones.delete(k);
  }
  const payload = Object.fromEntries(deleteTombstones.entries());
  void localSetPref(PREF_DELETE_TOMBSTONES, payload).catch(() => undefined);
}

export async function hydrateOfflineState(): Promise<void> {
  if (offlineStateHydrated) return;
  offlineStateHydrated = true;

  try {
    const savedHubWrites = await localGetPref<Record<string, PendingHubWrite>>(PREF_PENDING_HUB_WRITES);
    if (savedHubWrites && typeof savedHubWrites === "object") {
      for (const [k, entry] of Object.entries(savedHubWrites)) {
        if (!entry || typeof entry !== "object" || typeof entry.appId !== "string" || typeof entry.key !== "string") {
          continue;
        }
        if (isLocalOnlyCacheKey(entry.key)) continue;
        const existing = pendingHubWrites.get(k);
        if (!existing || entry.updatedAt > existing.updatedAt) {
          pendingHubWrites.set(k, entry);
        }
      }
    }

    const savedPrefWrites = await localGetPref<Record<string, { value: unknown; updatedAt: number }>>(
      PREF_PENDING_PREF_WRITES
    );
    if (savedPrefWrites && typeof savedPrefWrites === "object") {
      for (const [k, entry] of Object.entries(savedPrefWrites)) {
        if (!entry || typeof entry !== "object" || !SYNCABLE_PREFS.has(k)) continue;
        const existing = pendingPrefWrites.get(k);
        if (!existing || entry.updatedAt > existing.updatedAt) {
          pendingPrefWrites.set(k, entry);
        }
      }
    }

    const savedTombstones = await localGetPref<Record<string, number>>(PREF_DELETE_TOMBSTONES);
    if (savedTombstones && typeof savedTombstones === "object") {
      const cutoff = Date.now() - TOMBSTONE_TTL_MS;
      for (const [k, ts] of Object.entries(savedTombstones)) {
        if (typeof ts !== "number" || ts < cutoff) continue;
        const existing = deleteTombstones.get(k) ?? 0;
        if (ts > existing) {
          deleteTombstones.set(k, ts);
        }
      }
    }
  } catch {
    // ignore hydration errors
  }
}
