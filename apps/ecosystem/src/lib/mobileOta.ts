import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

export interface MobileOtaManifest {
  version: string;
  url: string;
  releasedAt?: string;
  notes?: string;
}

export type MobileOtaCheckResult =
  | { status: "up-to-date"; version: string }
  | { status: "ready"; version: string; notes?: string }
  | { status: "error"; error: string };

const DEFAULT_OTA_MANIFEST_URL =
  "https://github.com/30maliky/malik-ecosystem/releases/download/ota-latest/ota-manifest.json";

let pendingBundleId: string | null = null;
let checkInFlight: Promise<MobileOtaCheckResult> | null = null;
let readyCallback: ((info: { version: string; notes?: string }) => void) | null = null;
let lastCheckedAt = 0;

function getManifestUrl(): string {
  return (import.meta.env.VITE_OTA_MANIFEST_URL ?? "").trim() || DEFAULT_OTA_MANIFEST_URL;
}

function getFallbackBuildVersion(): string {
  return typeof __OTA_BUILD_VERSION__ !== "undefined" ? __OTA_BUILD_VERSION__ : "0.1.0";
}

async function resolveActiveVersion(): Promise<string> {
  try {
    const cur = await CapacitorUpdater.current();
    const b = cur.bundle;
    if (b.id === "builtin" || !b.version || b.version === "builtin") {
      return getFallbackBuildVersion();
    }
    return b.version;
  } catch {
    return getFallbackBuildVersion();
  }
}

export async function checkMobileOtaUpdate(): Promise<MobileOtaCheckResult> {
  if (!Capacitor.isNativePlatform()) {
    return { status: "up-to-date", version: getFallbackBuildVersion() };
  }
  if (checkInFlight) return checkInFlight;

  checkInFlight = (async (): Promise<MobileOtaCheckResult> => {
    try {
      const res = await CapacitorHttp.get({
        url: getManifestUrl(),
        headers: { "Cache-Control": "no-cache" }
      });

      if (res.status < 200 || res.status >= 300) {
        return { status: "error", error: `Manifest HTTP ${res.status}` };
      }

      const remote = (typeof res.data === "string" ? JSON.parse(res.data) : res.data) as
        | Partial<MobileOtaManifest>
        | undefined;

      if (!remote || typeof remote.version !== "string" || typeof remote.url !== "string") {
        return { status: "error", error: "Geçersiz OTA manifest biçimi." };
      }

      const activeVersion = await resolveActiveVersion();
      if (remote.version === activeVersion) {
        return { status: "up-to-date", version: activeVersion };
      }

      const bundle = await CapacitorUpdater.download({
        url: remote.url,
        version: remote.version
      });
      await CapacitorUpdater.next({ id: bundle.id });
      pendingBundleId = bundle.id;
      readyCallback?.({ version: remote.version, notes: remote.notes });

      return { status: "ready", version: remote.version, notes: remote.notes };
    } catch (err) {
      return {
        status: "error",
        error: err instanceof Error ? err.message : "OTA güncellemesi kontrol edilemedi."
      };
    } finally {
      lastCheckedAt = Date.now();
      checkInFlight = null;
    }
  })();

  return checkInFlight;
}

export async function applyPendingMobileOta(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (pendingBundleId) {
    await CapacitorUpdater.set({ id: pendingBundleId });
  } else {
    await CapacitorUpdater.reload();
  }
}

export function initMobileOta(
  onUpdateReady: (info: { version: string; notes?: string }) => void
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  readyCallback = onUpdateReady;
  void CapacitorUpdater.notifyAppReady().catch(() => undefined);
  void checkMobileOtaUpdate();

  const onVisibilityChange = () => {
    if (document.visibilityState !== "visible") return;
    if (Date.now() - lastCheckedAt < 60_000) return;
    void checkMobileOtaUpdate();
  };

  document.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    if (readyCallback === onUpdateReady) {
      readyCallback = null;
    }
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
