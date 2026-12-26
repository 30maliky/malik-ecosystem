import { checkMobileOtaUpdate } from "./mobileOta";
import { fetchReleaseRegistry } from "./releaseRegistry";
import type { ClientRuntime } from "./runtime";

export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.1.0";

export interface ReleaseManifest {
  version: string;
  releasedAt?: string;
  notes?: string;
  downloads?: {
    windows?: string;
    macos?: string;
    android?: string;
  };
}

/**
 * Returns > 0 if `remote` is newer than `current`, 0 if equal, < 0 if older.
 */
export function compareVersions(remote: string, current: string): number {
  const r = remote.replace(/^v/i, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const c = current.replace(/^v/i, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(r.length, c.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (r[i] ?? 0) - (c[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Fetches the zero-dependency `version.json` manifest from either a custom
 * `VITE_UPDATE_MANIFEST_URL` (e.g. GitHub Releases / own domain) or local `/version.json`.
 */
export async function fetchReleaseManifest(): Promise<ReleaseManifest | null> {
  const customUrl = (import.meta.env.VITE_UPDATE_MANIFEST_URL ?? "").trim();
  const targetUrl = customUrl || "./version.json";

  try {
    const res = await fetch(targetUrl, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as ReleaseManifest;
    if (!data || typeof data.version !== "string") return null;
    return data;
  } catch {
    return null;
  }
}

let waitingWorker: ServiceWorker | null = null;

/**
 * Registers the pure-standard offline PWA Service Worker in production Web builds.
 * Never activates inside Electron or Capacitor native shells.
 */
export function registerPwaServiceWorker(onUpdateReady: () => void): void {
  if (typeof window === "undefined") return;
  if (!import.meta.env.PROD) return;
  if (!("serviceWorker" in navigator)) return;
  if (window.malikDesktop || window.Capacitor?.isNativePlatform?.()) return;

  window.addEventListener("load", () => {
    void navigator.serviceWorker
      .register("./sw.js")
      .then((registration) => {
        if (registration.waiting) {
          waitingWorker = registration.waiting;
          onUpdateReady();
        }

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              waitingWorker = installing;
              onUpdateReady();
            }
          });
        });

        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            void registration.update().catch(() => undefined);
          }
        });
      })
      .catch(() => undefined);
  });

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

export function applyPwaUpdate(): void {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  } else {
    window.location.reload();
  }
}

export type UpdateCheckOutcome =
  | { status: "up-to-date"; currentVersion: string }
  | { status: "dev-mode"; latestPublished?: string }
  | { status: "desktop-checking" }
  | { status: "update-available"; version: string; downloadUrl?: string; notes?: string }
  | { status: "error"; error: string }
  | { status: "offline" };

/**
 * Unified manual update check across Desktop (Electron IPC), Mobile (version.json),
 * and Web/PWA (Service Worker + version.json).
 */
export async function checkForAppUpdate(runtime: ClientRuntime): Promise<UpdateCheckOutcome> {
  if (runtime.kind === "desktop" && window.malikDesktop?.updater) {
    const otaState = await window.malikDesktop.updater.getOtaState?.().catch(() => null);
    if (otaState && !otaState.packaged) {
      const registry = await fetchReleaseRegistry(6_000).catch(() => null);
      return {
        status: "dev-mode",
        latestPublished: registry?.ota?.version || registry?.latestVersion
      };
    }

    const [nativeRes, otaRes] = await Promise.all([
      window.malikDesktop.updater.check().catch(() => ({ ok: false, packaged: false })),
      checkMobileOtaUpdate({ ignoreDismissed: true, timeoutMs: 10_000 })
    ]);

    if (otaRes.status === "available" || otaRes.status === "ready") {
      return {
        status: "update-available",
        version: otaRes.version,
        notes: otaRes.notes
      };
    }

    if (!nativeRes.packaged) {
      return {
        status: "dev-mode",
        latestPublished: otaRes.status === "up-to-date" ? otaRes.version : undefined
      };
    }

    return nativeRes.ok ? { status: "desktop-checking" } : { status: "offline" };
  }

  if (runtime.kind === "mobile") {
    const ota = await checkMobileOtaUpdate({ ignoreDismissed: true, timeoutMs: 12_000 });
    if (ota.status === "available" || ota.status === "ready") {
      return {
        status: "update-available",
        version: ota.version,
        notes: ota.notes
      };
    }
    if (ota.status === "up-to-date") {
      return { status: "up-to-date", currentVersion: ota.version };
    }
    return { status: "error", error: ota.error };
  }

  if (runtime.kind === "web" && "serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    } catch {
      // ignore SW update check errors offline
    }
  }

  const manifest = await fetchReleaseManifest();
  if (!manifest) return { status: "offline" };

  if (compareVersions(manifest.version, APP_VERSION) > 0) {
    return {
      status: "update-available",
      version: manifest.version,
      downloadUrl: manifest.downloads?.android || undefined,
      notes: manifest.notes
    };
  }

  return { status: "up-to-date", currentVersion: APP_VERSION };
}
