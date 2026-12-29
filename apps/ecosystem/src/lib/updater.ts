import { compareSemver } from "@malik/shared";
import { checkMobileOtaUpdate } from "./mobileOta";
import { fetchReleaseRegistry } from "./releaseRegistry";
import type { ClientRuntime } from "./runtime";

export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.1.0";

/**
 * Returns > 0 if `remote` is newer than `current`, 0 if equal, < 0 if older.
 */
export function compareVersions(remote: string, current: string): number {
  return compareSemver(remote, current);
}

let waitingWorker: ServiceWorker | null = null;

let pwaSwRegistered = false;

/**
 * Registers the pure-standard offline PWA Service Worker in production Web builds.
 * Never activates inside Electron or Capacitor native shells.
 */
export function registerPwaServiceWorker(onUpdateReady: () => void): void {
  if (typeof window === "undefined") return;
  if (!import.meta.env.PROD) return;
  if (!("serviceWorker" in navigator)) return;
  if (window.malikDesktop || window.Capacitor?.isNativePlatform?.()) return;
  if (pwaSwRegistered) return;
  pwaSwRegistered = true;

  const registerNow = () => {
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
  };

  if (document.readyState === "complete") {
    registerNow();
  } else {
    window.addEventListener("load", registerNow, { once: true });
  }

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
 * Unified manual update check across Desktop (Electron IPC + ota-data),
 * Mobile (ota-data), and Web (Service Worker + ota-data registry.json).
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

  const registry = await fetchReleaseRegistry(8_000).catch(() => null);
  const remoteVersion = registry?.ota?.version || registry?.latestVersion;
  if (!remoteVersion) return { status: "offline" };

  if (compareVersions(remoteVersion, APP_VERSION) > 0) {
    return {
      status: "update-available",
      version: remoteVersion,
      notes: registry?.ota?.notes
    };
  }

  return { status: "up-to-date", currentVersion: APP_VERSION };
}
