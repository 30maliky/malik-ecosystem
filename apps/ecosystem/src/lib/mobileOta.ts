import { useSyncExternalStore } from "react";
import { Capacitor, CapacitorHttp, type PluginListenerHandle } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import {
  downloadAndInstallNativeApk,
  getNativeShellInfo,
  subscribeApkUpdateProgress
} from "../apps/downloader/nativeBridge";

export interface MobileOtaManifest {
  version: string;
  url: string;
  checksum?: string;
  releasedAt?: string;
  notes?: string;
}

interface AndroidShellManifest {
  nativeShellVersion: number;
  version: string;
  apkUrl: string;
  checksum?: string;
  releasedAt?: string;
  notes?: string;
}

export type MobileOtaPhase =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "applying"
  | "error"
  | "done";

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
  | { status: "available"; version: string; notes?: string }
  | { status: "ready"; version: string; notes?: string }
  | { status: "error"; error: string };

const DEFAULT_OTA_MANIFEST_URL =
  "https://github.com/30maliky/malik-ecosystem/releases/download/ota-latest/ota-manifest.json";
const DEFAULT_ANDROID_MANIFEST_URL =
  "https://github.com/30maliky/malik-ecosystem/releases/download/android-latest/android-manifest.json";
const NO_CACHE_HEADERS = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache"
};

function withCacheBust(rawUrl: string, extra?: Record<string, string>): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.set("t", String(Date.now()));
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        parsed.searchParams.set(k, v);
      }
    }
    return parsed.toString();
  } catch {
    const sep = rawUrl.includes("?") ? "&" : "?";
    const pairs = [`t=${Date.now()}`];
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
      }
    }
    return `${rawUrl}${sep}${pairs.join("&")}`;
  }
}

let otaState: MobileOtaState = {
  kind: Capacitor.isNativePlatform() ? "mobile" : "desktop",
  phase: Capacitor.isNativePlatform() ? "checking" : "done",
  percent: 0,
  error: null
};

const listeners = new Set<() => void>();
let pendingBundleId: string | null = null;
let pendingRemoteManifest: MobileOtaManifest | null = null;
let pendingNativeApkManifest: AndroidShellManifest | null = null;
let dismissedVersion: string | null = null;
let desktopUserApproved = false;
let desktopNativeAvailable = false;
let desktopNativeDownloaded = false;
let desktopNativePercent = 0;
let desktopOtaApplying = false;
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
    if (!Capacitor.isNativePlatform()) {
      const desktopUpdater = window.malikDesktop?.updater;
      if (desktopUpdater?.getOtaState) {
        const state = await desktopUpdater.getOtaState();
        if (state?.otaVersion) {
          return state.otaVersion;
        }
      }
      return getFallbackBuildVersion();
    }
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

export function dismissAvailableUpdate(): void {
  if (otaState.version) {
    dismissedVersion = otaState.version;
  }
  desktopUserApproved = false;
  setOtaState({ phase: "done", percent: 0, error: null });
}

export async function confirmAndDownloadUpdate(): Promise<void> {
  if (otaState.kind === "desktop") {
    desktopUserApproved = true;
    const updater = window.malikDesktop?.updater;

    // Layer 2: Native Electron .exe update takes priority when available or downloaded
    if (desktopNativeDownloaded && updater) {
      setOtaState({ phase: "applying", percent: 100, error: null });
      await updater.install();
      return;
    }
    if (updater && (desktopNativeAvailable || desktopNativePercent > 0)) {
      setOtaState({
        phase: "downloading",
        percent: Math.max(2, desktopNativePercent),
        error: null
      });
      if (desktopNativePercent === 0) {
        void updater.check().catch(() => undefined);
      }
      return;
    }

    // Layer 1: Desktop UI OTA hot-update (ota-manifest.json -> applyOta)
    if (pendingRemoteManifest && updater?.applyOta) {
      const manifest = pendingRemoteManifest;
      desktopOtaApplying = true;
      setOtaState({
        kind: "desktop",
        phase: "downloading",
        version: manifest.version,
        notes: manifest.notes,
        percent: 2,
        error: null
      });
      try {
        const res = await updater.applyOta(manifest);
        if (res?.ok) {
          setOtaState({
            kind: "desktop",
            phase: "applying",
            version: res.version ?? manifest.version,
            percent: 100,
            error: null
          });
          return;
        }
        setOtaState({
          kind: "desktop",
          phase: "error",
          percent: 0,
          error: res?.error || "Masaüstü OTA güncellemesi uygulanamadı."
        });
      } catch (err) {
        setOtaState({
          kind: "desktop",
          phase: "error",
          percent: 0,
          error: err instanceof Error ? err.message : "Masaüstü OTA güncellemesi uygulanamadı."
        });
      } finally {
        desktopOtaApplying = false;
      }
      return;
    }

    // Local / unpacked desktop build: reload cleanly to pick up latest assets
    setOtaState({ phase: "applying", percent: 100, error: null });
    window.setTimeout(() => {
      window.location.reload();
    }, 350);
    return;
  }

  // Layer 2: In-App Native Android APK Self-Updater (when nativeShellVersion increased)
  if (Capacitor.isNativePlatform() && pendingNativeApkManifest) {
    const apkManifest = pendingNativeApkManifest;
    const unsubProgress = subscribeApkUpdateProgress((evt) => {
      setOtaState({
        phase: evt.phase === "applying" ? "applying" : "downloading",
        percent: evt.percent
      });
    });
    try {
      setOtaState({
        phase: "downloading",
        version: apkManifest.version,
        notes: apkManifest.notes || "Yeni Android sistem kabuğu indiriliyor...",
        percent: 2,
        error: null
      });
      await downloadAndInstallNativeApk(
        withCacheBust(apkManifest.apkUrl, { v: apkManifest.version }),
        apkManifest.checksum
      );
      setOtaState({ phase: "done", percent: 100, error: null });
    } catch (err) {
      setOtaState({
        phase: "error",
        percent: 0,
        error: err instanceof Error ? err.message : "APK güncellemesi indirilemedi."
      });
    } finally {
      unsubProgress();
    }
    return;
  }

  // Layer 1: Mobile OTA download & apply after user confirmation
  const remote = pendingRemoteManifest;
  if (!Capacitor.isNativePlatform() || !remote || !remote.checksum) {
    setOtaState({ phase: "done", error: null });
    return;
  }

  let dlHandle: PluginListenerHandle | null = null;
  try {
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
      url: withCacheBust(remote.url, { v: remote.version }),
      version: remote.version,
      checksum: remote.checksum.trim()
    });

    pendingBundleId = bundle.id;
    setOtaState({ phase: "applying", percent: 100 });
    await CapacitorUpdater.set({ id: bundle.id });
    // Safety net: if WebView does not auto-reload immediately after set(), trigger reload explicitly
    window.setTimeout(() => {
      void CapacitorUpdater.reload().catch(() => undefined);
    }, 1_500);
  } catch (err) {
    setOtaState({
      phase: "error",
      percent: 0,
      error: err instanceof Error ? err.message : "Güncelleme paketi indirilemedi veya doğrulanamadı."
    });
  } finally {
    if (dlHandle) {
      void dlHandle.remove().catch(() => undefined);
    }
  }
}

export async function checkMobileOtaUpdate(
  options: { timeoutMs?: number; ignoreDismissed?: boolean } = {}
): Promise<MobileOtaCheckResult> {
  const { timeoutMs = 12_000, ignoreDismissed = false } = options;

  if (!Capacitor.isNativePlatform()) {
    return checkDesktopManifestUpdate({ timeoutMs, ignoreDismissed });
  }
  if (checkInFlight) return checkInFlight;

  const isBootCheck = otaState.phase === "idle" || otaState.phase === "checking";

  checkInFlight = (async (): Promise<MobileOtaCheckResult> => {
    try {
      if (isBootCheck) {
        setOtaState({ kind: "mobile", phase: "checking", percent: 0, error: null });
      }

      const fetchWithTimeout = (url: string, ms: number) =>
        Promise.race([
          CapacitorHttp.get({
            url: withCacheBust(url),
            headers: NO_CACHE_HEADERS
          }),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error("Güncelleme sunucusu zaman aşımına uğradı.")), ms)
          )
        ]);

      // Fetch native shell info, optional android-manifest.json, and ota-manifest.json in parallel
      const shellInfoPromise = getNativeShellInfo().catch(() => ({
        available: false,
        nativeShellVersion: 1
      }));
      const otaManifestPromise = fetchWithTimeout(getManifestUrl(), timeoutMs);
      const apkManifestPromise = shellInfoPromise.then((info) => {
        if (!info.available || info.nativeShellVersion < 2) return null;
        return fetchWithTimeout(DEFAULT_ANDROID_MANIFEST_URL, Math.min(timeoutMs, 8_000))
          .then((res) => ({ info, res }))
          .catch(() => null);
      });

      const [apkResult, otaResult] = await Promise.allSettled([
        apkManifestPromise,
        otaManifestPromise
      ]);

      // Layer 2 check: newer native Android shell APK takes priority when available
      if (apkResult.status === "fulfilled" && apkResult.value) {
        const { info: shellInfo, res: apkManifestRes } = apkResult.value;
        if (apkManifestRes.status >= 200 && apkManifestRes.status < 300) {
          try {
            const apkRemote = (
              typeof apkManifestRes.data === "string"
                ? JSON.parse(apkManifestRes.data)
                : apkManifestRes.data
            ) as Partial<AndroidShellManifest> | undefined;
            if (
              apkRemote &&
              typeof apkRemote.nativeShellVersion === "number" &&
              apkRemote.nativeShellVersion > shellInfo.nativeShellVersion &&
              typeof apkRemote.apkUrl === "string" &&
              apkRemote.apkUrl.startsWith("https://")
            ) {
              const ver = apkRemote.version || `shell-v${apkRemote.nativeShellVersion}`;
              if (ignoreDismissed || dismissedVersion !== ver) {
                pendingNativeApkManifest = {
                  nativeShellVersion: apkRemote.nativeShellVersion,
                  version: ver,
                  apkUrl: apkRemote.apkUrl,
                  checksum: typeof apkRemote.checksum === "string" ? apkRemote.checksum : undefined,
                  notes: apkRemote.notes || "Yeni Android sistem özellikleri (tek dokunuşla güncellenir)."
                };
                pendingRemoteManifest = null;
                setOtaState({
                  kind: "mobile",
                  phase: "available",
                  version: ver,
                  notes: pendingNativeApkManifest.notes,
                  percent: 0,
                  error: null
                });
                return { status: "available", version: ver, notes: pendingNativeApkManifest.notes };
              }
            }
          } catch {
            // Non-fatal: continue seamlessly to Layer 1 OTA
          }
        }
      }

      pendingNativeApkManifest = null;

      if (otaResult.status === "rejected") {
        throw otaResult.reason;
      }

      const manifestRes = otaResult.value;
      if (manifestRes.status < 200 || manifestRes.status >= 300) {
        if (isBootCheck) setOtaState({ phase: "done", error: null });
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
        if (isBootCheck) setOtaState({ phase: "done", error: null });
        return { status: "error", error: "Geçersiz OTA manifest biçimi (checksum eksik)." };
      }

      const activeVersion = await resolveActiveVersion();
      if (remote.version === activeVersion) {
        setOtaState({ phase: "done", version: activeVersion, percent: 100, error: null });
        return { status: "up-to-date", version: activeVersion };
      }

      if (!ignoreDismissed && dismissedVersion === remote.version) {
        setOtaState({ phase: "done", version: activeVersion, percent: 0, error: null });
        return { status: "up-to-date", version: activeVersion };
      }

      // Present update to the user first; only download & apply after explicit confirmation
      pendingRemoteManifest = remote as MobileOtaManifest;
      setOtaState({
        kind: "mobile",
        phase: "available",
        version: remote.version,
        notes: remote.notes,
        percent: 0,
        error: null
      });
      return { status: "available", version: remote.version, notes: remote.notes };
    } catch (err) {
      if (isBootCheck) setOtaState({ phase: "done", error: null });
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

async function checkDesktopManifestUpdate(
  options: { timeoutMs?: number; ignoreDismissed?: boolean } = {}
): Promise<MobileOtaCheckResult> {
  const { timeoutMs = 5_000, ignoreDismissed = false } = options;
  const desktopUpdater = window.malikDesktop?.updater;

  let desktopPackaged = false;
  if (desktopUpdater?.getOtaState) {
    try {
      const otaInfo = await desktopUpdater.getOtaState();
      desktopPackaged = Boolean(otaInfo?.packaged);
    } catch {
      desktopPackaged = false;
    }
  }

  const activeVersion = await resolveActiveVersion();

  // In dev/unpacked mode (packaged === false), never block startup with an update gate
  if (!desktopPackaged && !ignoreDismissed) {
    return { status: "up-to-date", version: activeVersion };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const resp = await fetch(withCacheBust(getManifestUrl()), {
      cache: "no-store",
      signal: controller.signal
    });
    window.clearTimeout(timer);
    if (!resp.ok) {
      return { status: "up-to-date", version: activeVersion };
    }
    const remote = (await resp.json()) as Partial<MobileOtaManifest>;
    if (!remote?.version || typeof remote.url !== "string" || !remote.url.trim()) {
      return { status: "up-to-date", version: activeVersion };
    }
    if (remote.version === activeVersion) {
      pendingRemoteManifest = null;
      return { status: "up-to-date", version: activeVersion };
    }
    if (!ignoreDismissed && dismissedVersion === remote.version) {
      return { status: "up-to-date", version: activeVersion };
    }

    pendingRemoteManifest = {
      version: remote.version,
      url: remote.url,
      checksum: typeof remote.checksum === "string" ? remote.checksum : undefined,
      releasedAt: typeof remote.releasedAt === "string" ? remote.releasedAt : undefined,
      notes: typeof remote.notes === "string" ? remote.notes : undefined
    };

    if (!desktopNativeAvailable && !desktopNativeDownloaded) {
      setOtaState({
        kind: "desktop",
        phase: "available",
        version: remote.version,
        notes: remote.notes,
        percent: 0,
        error: null
      });
    }
    return { status: "available", version: remote.version, notes: remote.notes };
  } catch {
    return { status: "up-to-date", version: activeVersion };
  }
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
  void checkMobileOtaUpdate({ timeoutMs: 12_000 });

  const onVisibilityChange = () => {
    if (document.visibilityState !== "visible") return;
    if (
      otaState.phase === "available" ||
      otaState.phase === "downloading" ||
      otaState.phase === "applying" ||
      otaState.phase === "error"
    ) {
      return;
    }
    if (Date.now() - lastCheckedAt < 45_000) return;
    void checkMobileOtaUpdate({ timeoutMs: 12_000 });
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

  // Also check rolling release manifest on startup so Desktop always shows available updates
  void checkDesktopManifestUpdate({ timeoutMs: 5_000 });

  return updater.onStatus((status) => {
    if (status.state === "checking") {
      if (otaState.phase !== "available" && !desktopOtaApplying) {
        setOtaState({ kind: "desktop", phase: "checking", percent: 0, error: null });
      }
    } else if (status.state === "available") {
      desktopNativeAvailable = true;
      const ver = status.version ? `v${status.version}` : undefined;
      if (ver && dismissedVersion === ver) return;
      setOtaState({
        kind: "desktop",
        phase: desktopUserApproved ? "downloading" : "available",
        version: ver,
        notes: "Yeni masaüstü sürümü hazır. Onayladığında indirilip otomatik uygulanacak.",
        percent: desktopUserApproved ? Math.max(2, desktopNativePercent) : 0,
        error: null
      });
    } else if (status.state === "downloading") {
      const pct = Math.max(2, Math.min(99, Math.round(status.percent ?? 0)));
      if (desktopOtaApplying) {
        setOtaState({
          kind: "desktop",
          phase: "downloading",
          percent: pct,
          error: null
        });
        return;
      }
      desktopNativePercent = pct;
      if (desktopUserApproved) {
        setOtaState({
          kind: "desktop",
          phase: "downloading",
          percent: desktopNativePercent,
          error: null
        });
      }
    } else if (status.state === "downloaded") {
      desktopNativeAvailable = true;
      desktopNativeDownloaded = true;
      desktopNativePercent = 100;
      const ver = status.version ? `v${status.version}` : otaState.version;
      if (desktopUserApproved) {
        setOtaState({
          kind: "desktop",
          phase: "applying",
          version: ver,
          percent: 100,
          error: null
        });
        window.setTimeout(() => {
          void updater.install();
        }, 700);
      } else if (!ver || dismissedVersion !== ver) {
        setOtaState({
          kind: "desktop",
          phase: "available",
          version: ver,
          notes: "Yeni masaüstü sürümü indirildi ve kuruluma hazır.",
          percent: 0,
          error: null
        });
      }
    } else if (status.state === "error") {
      if (desktopOtaApplying) return;
      if (otaState.phase === "downloading") {
        setOtaState({
          kind: "desktop",
          phase: "error",
          percent: 0,
          error: status.message || "Masaüstü güncellemesi indirilemedi."
        });
      } else if (otaState.phase === "checking") {
        setOtaState({ kind: "desktop", phase: "done", percent: 0, error: null });
      }
    } else {
      if (otaState.phase === "checking") {
        setOtaState({ kind: "desktop", phase: "done", percent: 0, error: null });
      }
    }
  });
}
