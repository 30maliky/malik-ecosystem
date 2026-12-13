import { useSyncExternalStore } from "react";
import { Capacitor, CapacitorHttp, type PluginListenerHandle } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

export interface MobileOtaManifest {
  version: string;
  url: string;
  checksum?: string;
  releasedAt?: string;
  notes?: string;
}

export type MobileOtaPhase = "idle" | "checking" | "downloading" | "applying" | "done";

export interface MobileOtaState {
  kind: "mobile" | "desktop";
  phase: MobileOtaPhase;
  percent: number;
  version?: string;
  notes?: string;
  error?: string | null;
}

export type MobileOtaCheckResult =
  | { status: "up-to-date"; version: string }
  | { status: "ready"; version: string; notes?: string }
  | { status: "error"; error: string };

const DEFAULT_OTA_MANIFEST_URL =
  "https://github.com/30maliky/malik-ecosystem/releases/download/ota-latest/ota-manifest.json";

let otaState: MobileOtaState = {
  kind: Capacitor.isNativePlatform() ? "mobile" : "desktop",
  phase: Capacitor.isNativePlatform() ? "checking" : "done",
  percent: 0,
  error: null
};

const listeners = new Set<() => void>();
let pendingBundleId: string | null = null;
let checkInFlight: Promise<MobileOtaCheckResult> | null = null;
let lastCheckedAt = 0;

function emit() {
  for (const listener of listeners) listener();
}

function setOtaState(patch: Partial<MobileOtaState>) {
  otaState = { ...otaState, ...patch };
  emit();
}

export function useMobileOtaState(): MobileOtaState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => otaState,
    () => otaState
  );
}

function getManifestUrl(): string {
  return (import.meta.env.VITE_OTA_MANIFEST_URL ?? "").trim() || DEFAULT_OTA_MANIFEST_URL;
}

function getFallbackBuildVersion(): string {
  return typeof __OTA_BUILD_VERSION__ !== "undefined" ? __OTA_BUILD_VERSION__ : "0.1.0";
}

export async function getActiveAppVersion(): Promise<string> {
  return resolveActiveVersion();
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

export async function checkMobileOtaUpdate(
  options: { autoApply?: boolean; timeoutMs?: number } = {}
): Promise<MobileOtaCheckResult> {
  const { autoApply = true, timeoutMs = 8_000 } = options;

  if (!Capacitor.isNativePlatform()) {
    setOtaState({ phase: "done", percent: 0, error: null });
    return { status: "up-to-date", version: getFallbackBuildVersion() };
  }
  if (checkInFlight) return checkInFlight;

  checkInFlight = (async (): Promise<MobileOtaCheckResult> => {
    let dlHandle: PluginListenerHandle | null = null;

    try {
      setOtaState({ phase: "checking", percent: 0, error: null });

      const manifestRes = await Promise.race([
        CapacitorHttp.get({
          url: getManifestUrl(),
          headers: { "Cache-Control": "no-cache" }
        }),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error("Zaman aşımı")), timeoutMs)
        )
      ]);

      if (manifestRes.status < 200 || manifestRes.status >= 300) {
        setOtaState({ phase: "done", error: null });
        return { status: "error", error: `Manifest HTTP ${manifestRes.status}` };
      }

      const remote = (
        typeof manifestRes.data === "string" ? JSON.parse(manifestRes.data) : manifestRes.data
      ) as Partial<MobileOtaManifest> | undefined;

      if (
        !remote ||
        typeof remote.version !== "string" ||
        typeof remote.url !== "string" ||
        typeof remote.checksum !== "string" ||
        !remote.checksum.trim()
      ) {
        setOtaState({ phase: "done", error: null });
        return { status: "error", error: "Geçersiz OTA manifest biçimi (checksum eksik)." };
      }

      const activeVersion = await resolveActiveVersion();
      if (remote.version === activeVersion) {
        setOtaState({ phase: "done", version: activeVersion, percent: 100, error: null });
        return { status: "up-to-date", version: activeVersion };
      }

      setOtaState({
        phase: "downloading",
        version: remote.version,
        notes: remote.notes,
        percent: 2,
        error: null
      });

      dlHandle = await CapacitorUpdater.addListener("download", (evt) => {
        const pct = Math.max(2, Math.min(99, Math.round(evt.percent || 0)));
        setOtaState({ percent: pct });
      });

      const bundle = await CapacitorUpdater.download({
        url: remote.url,
        version: remote.version,
        checksum: remote.checksum.trim()
      });

      pendingBundleId = bundle.id;

      if (autoApply) {
        setOtaState({ phase: "applying", percent: 100 });
        await CapacitorUpdater.set({ id: bundle.id });
      } else {
        await CapacitorUpdater.next({ id: bundle.id });
        setOtaState({ phase: "done", percent: 100 });
      }

      return { status: "ready", version: remote.version, notes: remote.notes };
    } catch (err) {
      setOtaState({ phase: "done", error: null });
      return {
        status: "error",
        error: err instanceof Error ? err.message : "OTA güncellemesi kontrol edilemedi."
      };
    } finally {
      if (dlHandle) {
        void dlHandle.remove().catch(() => undefined);
      }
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

export function initMobileOta(): () => void {
  if (!Capacitor.isNativePlatform()) {
    setOtaState({ phase: "done", percent: 0, error: null });
    return () => {};
  }

  void CapacitorUpdater.notifyAppReady().catch(() => undefined);
  void checkMobileOtaUpdate({ autoApply: true, timeoutMs: 7_000 });

  const onVisibilityChange = () => {
    if (document.visibilityState !== "visible") return;
    if (Date.now() - lastCheckedAt < 45_000) return;
    void checkMobileOtaUpdate({ autoApply: true, timeoutMs: 7_000 });
  };

  document.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}

export function initDesktopUpdate(): () => void {
  const updater = window.malikDesktop?.updater;
  if (!updater) {
    setOtaState({ kind: "desktop", phase: "done", percent: 0, error: null });
    return () => {};
  }

  return updater.onStatus((status) => {
    if (status.state === "checking") {
      setOtaState({ kind: "desktop", phase: "checking", percent: 0, error: null });
    } else if (status.state === "available") {
      setOtaState({
        kind: "desktop",
        phase: "downloading",
        version: status.version ? `v${status.version}` : undefined,
        notes: "Yeni masaüstü sürümü indiriliyor.",
        percent: 2,
        error: null
      });
    } else if (status.state === "downloading") {
      setOtaState({
        kind: "desktop",
        phase: "downloading",
        percent: Math.max(2, Math.min(99, Math.round(status.percent ?? 0))),
        error: null
      });
    } else if (status.state === "downloaded") {
      setOtaState({
        kind: "desktop",
        phase: "applying",
        version: status.version ? `v${status.version}` : undefined,
        percent: 100,
        error: null
      });
      window.setTimeout(() => {
        void updater.install();
      }, 900);
    } else if (status.state === "not-available" || status.state === "error" || status.state === "idle") {
      setOtaState({ kind: "desktop", phase: "done", error: null });
    }
  });
}
