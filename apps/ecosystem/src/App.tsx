import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent
} from "react";
import { flushSync } from "react-dom";
import { Home, Settings, WifiOff, X } from "lucide-react";
import type { ThemeMode } from "@malik/shared";
import {
  Button,
  CommandPalette,
  ConfirmProvider,
  LogoLoader,
  OverlayScrollbar,
  ToastProvider,
  type CommandItem
} from "@malik/ui";
import { AuthGateView } from "./components/auth/AuthGateView";
import { HubView } from "./components/hub/HubView";
import { AppHost } from "./components/layout/AppHost";
import { DesktopTitlebar } from "./components/layout/DesktopTitlebar";
import { ShortcutsModal } from "./components/layout/SystemModals";
import { cloudSync, initCloudSync, useCloudSyncState } from "./core/cloudSync";
import { subscribeCloudHubContent } from "./core/contentSync";
import { downloaderActions, startDownloaderCloudSync } from "./apps/downloader/store";
import {
  consumeNativeSharedUrl,
  subscribeNativeSharedUrl,
  updateNativeYtDlpSilently
} from "./apps/downloader/nativeBridge";
import { idbGetPref, idbSetPref } from "./core/idbStorage";
import { getAllApps, getAppById, isAppDisabledOnRuntime } from "./core/registry";
import { navigateTo, parseLocation, subscribeLocation, type ParsedLocation } from "./core/router";
import { ecosystemServices } from "./core/services";
import {
  formatShortcutLabel,
  matchesShortcut,
  setShortcutsSnapshot,
  useShortcuts,
  type ShortcutMap
} from "./core/shortcuts";
import {
  applyPendingMobileOta,
  confirmAndDownloadUpdate,
  dismissAvailableUpdate,
  initDesktopUpdate,
  initMobileOta,
  useMobileOtaState,
  type MobileOtaState
} from "./lib/mobileOta";
import { BrandMark } from "./components/brand/BrandMark";
import { getClientRuntime } from "./lib/runtime";
import {
  applyPwaUpdate,
  registerPwaServiceWorker
} from "./lib/updater";

function getInitialTheme(): ThemeMode {
  if (window.malikDesktop?.initialTheme === "dark") return "dark";
  if (window.malikDesktop?.initialTheme === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

function DesktopBrowserAuthBridge({ authState }: { authState: string }) {
  const [phase, setPhase] = useState<"idle" | "working" | "done" | "error">("idle");
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleContinue() {
    setPhase("working");
    setErrorText(null);
    const res = await cloudSync.completeDesktopBrowserPopupAuth(authState);
    if (res.ok) {
      setPhase("done");
      window.setTimeout(() => {
        try {
          window.close();
        } catch {
          // Browser may block programmatic close
        }
      }, 700);
    } else {
      setPhase("error");
      setErrorText(res.error ?? "Google girişi tamamlanamadı.");
    }
  }

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-grid-bg" aria-hidden="true" />
      <main className="auth-gate-main">
        <section className="panel auth-gate-card">
          <div className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <BrandMark size={38} className="auth-gate-logo" />
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Masaüstü Oturumu</span>
              </div>
            </div>
          </div>
          <div className="auth-gate-body">
            <div className="auth-gate-heading">
              <span className="auth-gate-kicker">CHROME · GOOGLE OTURUMU</span>
              <h1 className="auth-gate-title">
                {phase === "done" ? "Giriş tamamlandı" : "Google hesabını seç"}
              </h1>
              <p className="auth-gate-desc">
                {phase === "done"
                  ? "Oturumun masaüstü uygulamasına aktarıldı. Bu sekmeyi kapatabilirsin."
                  : "Tarayıcında açık olan Google hesabını seçtiğinde Malik Ecosystem otomatik olarak açılacak."}
              </p>
            </div>
            {errorText && (
              <div className="auth-gate-error" role="alert">
                {errorText}
              </div>
            )}
            {phase !== "done" && (
              <Button
                variant="primary"
                size="md"
                loading={phase === "working"}
                onClick={() => void handleContinue()}
              >
                {phase === "working" ? "Google bekleniyor..." : "Google ile Devam Et"}
              </Button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function MobileOtaGateView({ ota }: { ota: MobileOtaState }) {
  const isAvailable = ota.phase === "available";
  const isDownloading = ota.phase === "downloading";
  const isApplying = ota.phase === "applying";
  const isError = ota.phase === "error";

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-grid-bg" aria-hidden="true" />
      <main className="auth-gate-main">
        <section className="panel auth-gate-card" aria-live="polite">
          <header className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <BrandMark size={38} className="auth-gate-logo" />
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Güncelleme Merkezi</span>
              </div>
            </div>
            {ota.version && <span className="auth-gate-foot-ver">{ota.version}</span>}
          </header>

          <div className="auth-gate-body">
            <div className="auth-gate-heading">
              <span className={`auth-gate-kicker${isError ? " is-error" : ""}`}>
                {isError
                  ? "GÜNCELLEME HATASI"
                  : isAvailable
                    ? "YENİ SÜRÜM MEVCUT"
                    : isApplying
                      ? "UYGULANIYOR"
                      : isDownloading
                        ? "İNDİRİLİYOR"
                        : "KONTROL EDİLİYOR"}
              </span>
              <h1 className="auth-gate-title">
                {isError
                  ? "Güncelleme uygulanamadı"
                  : isAvailable
                    ? "Yeni güncelleme hazır"
                    : isApplying
                      ? ota.kind === "desktop"
                        ? "Yeniden başlatılıyor..."
                        : "Yeni sürüm başlatılıyor..."
                      : isDownloading
                        ? "Güncelleme indiriliyor"
                        : "Güncellemeler kontrol ediliyor"}
              </h1>
              <p className="auth-gate-desc">
                {isError
                  ? "Paket indirilirken veya doğrulanırken bir sorun oluştu. Tekrar deneyebilir ya da şimdilik geçebilirsin."
                  : isAvailable
                    ? "Onay verdiğinde güncelleme indirilip otomatik olarak uygulanacak."
                    : isDownloading
                      ? "Güncelleme tamamlanınca uygulama otomatik olarak yenilenecek."
                      : isApplying
                        ? "Yeni sürüm uygulanıyor, lütfen bekle."
                        : "En güncel ekosistem sürümü doğrulanıyor..."}
              </p>
              {isError && ota.error && (
                <div className="ota-error-box" role="alert">
                  <span className="ota-error-label">HATA DETAYI</span>
                  <p className="ota-error-text">{ota.error}</p>
                </div>
              )}
              {ota.notes && (isAvailable || isDownloading || isApplying) && (
                <div className="ota-notes">
                  <span className="ota-notes-label">YENİLİKLER</span>
                  <p className="ota-notes-text">{ota.notes}</p>
                </div>
              )}
            </div>

            {isError ? (
              <div className="ota-actions">
                <button
                  type="button"
                  className="ota-btn-primary"
                  onClick={() => void confirmAndDownloadUpdate()}
                >
                  Tekrar Dene
                </button>
                <button
                  type="button"
                  className="ota-btn-secondary"
                  onClick={() => dismissAvailableUpdate()}
                >
                  Daha Sonra
                </button>
              </div>
            ) : isAvailable ? (
              <div className="ota-actions">
                <button
                  type="button"
                  className="ota-btn-primary"
                  onClick={() => void confirmAndDownloadUpdate()}
                >
                  Şimdi Güncelle
                </button>
                <button
                  type="button"
                  className="ota-btn-secondary"
                  onClick={() => dismissAvailableUpdate()}
                >
                  Daha Sonra
                </button>
              </div>
            ) : (
              <div className="ota-progress-wrap">
                <div className="ota-progress-track">
                  <div
                    className={`ota-progress-fill${!isDownloading && !isApplying ? " is-indeterminate" : ""}`}
                    style={
                      isDownloading || isApplying ? { width: `${ota.percent}%` } : undefined
                    }
                  />
                </div>
                <div className="ota-progress-meta">
                  <span>
                    {isApplying
                      ? "Paket hazırlanıyor..."
                      : isDownloading
                        ? ota.kind === "desktop" ? "Kurulum paketi indiriliyor" : "OTA paketi indiriliyor"
                        : "Sunucu kontrol ediliyor"}
                  </span>
                  {(isDownloading || isApplying) && (
                    <span className="ota-progress-pct">%{ota.percent}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export function App() {
  const desktopAuthState = useMemo(() => {
    if (window.malikDesktop) return null;
    return new URLSearchParams(window.location.search).get("desktop_auth_state");
  }, []);

  if (desktopAuthState) {
    return <DesktopBrowserAuthBridge authState={desktopAuthState} />;
  }

  return <EcosystemAppInner />;
}

function EcosystemAppInner() {
  const apps = useMemo(() => getAllApps(), []);
  const hubApps = useMemo(() => apps.filter((app) => !app.hiddenFromHub), [apps]);
  const runtime = useMemo(() => getClientRuntime(), []);
  const cloud = useCloudSyncState();
  const ota = useMobileOtaState();
  const isAuthenticated = Boolean(cloud.userUid);
  const isOtaChecking =
    (runtime.kind === "mobile" || runtime.kind === "desktop") && ota.phase === "checking";
  const isOtaDownloading =
    (runtime.kind === "mobile" || runtime.kind === "desktop") &&
    (ota.phase === "available" ||
      ota.phase === "downloading" ||
      ota.phase === "applying" ||
      ota.phase === "error");
  const needsAuthGate = cloud.authReady && !isAuthenticated;
  const needsInteractiveGate = isOtaDownloading || needsAuthGate;

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [offlineDismissed, setOfflineDismissed] = useState(false);

  const [loaderPhase, setLoaderPhase] = useState<
    "playing" | "cycle-done" | "paused" | "fading" | "hidden"
  >("playing");
  const [loaderKey, setLoaderKey] = useState(0);
  const [location, setLocation] = useState<ParsedLocation>(() => parseLocation());
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const initialDesktopSidebar =
    typeof window.malikDesktop?.initialSidebarOpen === "boolean"
      ? window.malikDesktop.initialSidebarOpen
      : true;
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    window.innerWidth > 860 ? initialDesktopSidebar : false
  );
  const desktopSidebarPrefRef = useRef<boolean>(initialDesktopSidebar);
  const lastAppIdRef = useRef<string | null>(location.appId);
  const [transitionsEnabled, setTransitionsEnabled] = useState(true);
  const transitionsEnabledRef = useRef(true);
  const shortcuts = useShortcuts();
  const [navCollapsed, setNavCollapsed] = useState<Record<string, Record<string, boolean>>>({});
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [updateBanner, setUpdateBanner] = useState<{
    kind: "pwa" | "desktop" | "mobile";
    label: string;
    actionLabel: string;
    url?: string;
  } | null>(null);

  const activeApp = useMemo(() => {
    const found = getAppById(location.appId);
    return found && found.kind !== "tool" && !isAppDisabledOnRuntime(found, runtime)
      ? found
      : undefined;
  }, [location.appId, runtime]);
  const activeToolApp = useMemo(() => {
    const found = getAppById(activeToolId);
    return found && found.kind === "tool" && !isAppDisabledOnRuntime(found, runtime)
      ? found
      : undefined;
  }, [activeToolId, runtime]);

  useEffect(() => {
    transitionsEnabledRef.current = transitionsEnabled;
  }, [transitionsEnabled]);

  const triggerTransitionLoader = useCallback(() => {
    if (!transitionsEnabledRef.current) return;
    setLoaderKey((prev) => prev + 1);
    setLoaderPhase("playing");
  }, []);

  useEffect(() => {
    lastAppIdRef.current = location.appId;
  }, [location.appId]);

  // Keep clean URL synchronized with browser Back/Forward navigation
  useEffect(() => {
    return subscribeLocation((next) => {
      if (lastAppIdRef.current !== next.appId && transitionsEnabledRef.current) {
        setLoaderKey((k) => k + 1);
        setLoaderPhase("playing");
      }
      startTransition(() => {
        setLocation(next);
      });
    });
  }, []);

  // Prevent mobile drawer from popping open when shrinking a desktop window across 860px
  useEffect(() => {
    let wasDesktop = window.innerWidth > 860;
    function onResize() {
      const isDesktopNow = window.innerWidth > 860;
      if (wasDesktop && !isDesktopNow) {
        setSidebarOpen(false);
      } else if (!wasDesktop && isDesktopNow) {
        setSidebarOpen(desktopSidebarPrefRef.current);
      }
      wasDesktop = isDesktopNow;
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Hydrate theme, sidebar and menu-group preferences ONCE at startup from local database.
  // Keeping them in App state means switching Hub <-> apps never resets or flashes them.
  useEffect(() => {
    void ecosystemServices.db.getPref<ThemeMode>("theme").then((saved) => {
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
      }
    });

    void ecosystemServices.db.getPref<boolean>("sidebar-open").then((saved) => {
      if (typeof saved === "boolean") {
        desktopSidebarPrefRef.current = saved;
        if (window.innerWidth > 860) {
          setSidebarOpen(saved);
        }
      }
    });

    void ecosystemServices.db.getPref<boolean>("transitions-enabled").then((saved) => {
      if (typeof saved === "boolean") {
        setTransitionsEnabled(saved);
      }
    });

    void ecosystemServices.db
      .getPref<Partial<ShortcutMap>>("custom-shortcuts")
      .then((saved) => setShortcutsSnapshot(saved));

    // Startup behavior: optionally reopen last visited app + exact route on this device
    if (parseLocation().appId === null) {
      void Promise.all([
        ecosystemServices.db.getPref<"hub" | "last-app">("startup-behavior"),
        ecosystemServices.db.getPref<{ appId?: string; routeId?: string | null }>("last-location"),
        ecosystemServices.db.getPref<string>("last-app-id")
      ]).then(([behavior, lastLoc, legacyLastId]) => {
        const targetId = lastLoc?.appId || legacyLastId;
        if (behavior === "last-app" && targetId) {
          const target = getAppById(targetId);
          if (target && target.kind !== "tool" && !isAppDisabledOnRuntime(target, runtime)) {
            const targetRoute = lastLoc?.routeId || target.defaultRoute;
            navigateTo(target.id, targetRoute, true);
            setLocation({ appId: target.id, routeId: targetRoute });
          }
        }
      });
    }

    void Promise.all(
      apps.map(async (app) => {
        const saved = await ecosystemServices.db.getPref<Record<string, boolean>>(
          `nav-collapsed:${app.id}`
        );
        return [app.id, saved] as const;
      })
    ).then((entries) => {
      const merged: Record<string, Record<string, boolean>> = {};
      for (const [id, saved] of entries) {
        if (saved && typeof saved === "object") {
          merged[id] = saved;
        }
      }
      if (Object.keys(merged).length > 0) {
        setNavCollapsed((prev) => ({ ...prev, ...merged }));
      }
    });

    void initCloudSync();

    function handleCloudPrefUpdated(event: Event) {
      const detail = (event as CustomEvent<{ key?: string; value?: unknown }>).detail;
      if (!detail?.key) return;
      if (detail.key === "theme" && (detail.value === "light" || detail.value === "dark")) {
        setTheme(detail.value);
      } else if (detail.key === "transitions-enabled" && typeof detail.value === "boolean") {
        setTransitionsEnabled(detail.value);
      } else if (detail.key === "custom-shortcuts" && detail.value && typeof detail.value === "object") {
        setShortcutsSnapshot(detail.value as Partial<ShortcutMap>);
      }
    }

    window.addEventListener("malik:cloud-pref-updated", handleCloudPrefUpdated);
    return () => window.removeEventListener("malik:cloud-pref-updated", handleCloudPrefUpdated);
  }, [apps]);

  const handleSidebarOpenChange = useCallback((next: boolean) => {
    setSidebarOpen(next);
    window.dispatchEvent(new CustomEvent("malik:sidebar-changed", { detail: next }));
    if (window.innerWidth > 860) {
      desktopSidebarPrefRef.current = next;
      void ecosystemServices.db.setPref("sidebar-open", next);
    }
  }, []);

  const handleToggleSection = useCallback((appId: string, sectionId: string) => {
    setNavCollapsed((prev) => {
      const current = prev[appId] ?? {};
      const nextForApp = { ...current, [sectionId]: !current[sectionId] };
      void ecosystemServices.db.setPref(`nav-collapsed:${appId}`, nextForApp);
      return { ...prev, [appId]: nextForApp };
    });
  }, []);

  const openHub = useCallback(() => {
    if (window.innerWidth <= 860) {
      handleSidebarOpenChange(false);
    }
    if (location.appId !== null) {
      triggerTransitionLoader();
    }
    navigateTo(null);
    setLocation({ appId: null, routeId: null });
  }, [handleSidebarOpenChange, location.appId, triggerTransitionLoader]);

  const openApp = useCallback(
    (appId: string, routeId?: string | null) => {
      if (window.innerWidth <= 860) {
        handleSidebarOpenChange(false);
      }
      const target = getAppById(appId);
      if (!target) {
        if (location.appId !== null) {
          triggerTransitionLoader();
        }
        navigateTo(null);
        setLocation({ appId: null, routeId: null });
        return;
      }
      if (isAppDisabledOnRuntime(target, runtime)) {
        return;
      }
      if (target.kind === "tool") {
        setActiveToolId(target.id);
        return;
      }
      const resolvedRoute = routeId ?? target.defaultRoute;
      const isSwitchingApp = location.appId !== target.id;
      if (isSwitchingApp) {
        triggerTransitionLoader();
        target.preloadPages?.();
      }
      navigateTo(target.id, resolvedRoute);
      startTransition(() => {
        setLocation({ appId: target.id, routeId: resolvedRoute });
      });
      if (target.id !== "settings") {
        void ecosystemServices.db.setPref("last-location", {
          appId: target.id,
          routeId: resolvedRoute
        });
      }
    },
    [handleSidebarOpenChange, location.appId, runtime, triggerTransitionLoader]
  );

  const handleLoaderCycleComplete = useCallback(() => {
    setLoaderPhase((prev) => (prev === "playing" ? "cycle-done" : prev));
  }, []);

  // Zero-dependency update listeners across Web/PWA, Electron Desktop, and Capacitor Mobile
  useEffect(() => {
    registerPwaServiceWorker(() => {
      setUpdateBanner({
        kind: "pwa",
        label: "Yeni sürüm arka planda hazırlandı",
        actionLabel: "Yenile"
      });
    });

    if (runtime.kind === "desktop" && window.malikDesktop?.updater) {
      return initDesktopUpdate();
    }

    if (runtime.kind === "mobile") {
      return initMobileOta();
    }

    return undefined;
  }, [runtime.kind]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setOfflineDismissed(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setOfflineDismissed(false);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!cloud.userUid || runtime.kind === "desktop") return undefined;
    return subscribeCloudHubContent(cloud.userUid);
  }, [cloud.userUid, runtime.kind]);

  useEffect(() => {
    if (!cloud.userUid) return undefined;
    return startDownloaderCloudSync(cloud.userUid, runtime.kind === "desktop");
  }, [cloud.userUid, runtime.kind]);

  // Android Share Target (Paylaş -> Malik Ecosystem) & weekly silent yt-dlp self-update
  useEffect(() => {
    if (runtime.kind !== "mobile" || !cloud.userUid) return undefined;

    const openWithSharedUrl = (sharedUrl: string) => {
      downloaderActions.setIncomingSharedUrl(sharedUrl);
      setActiveToolId("downloader");
    };

    void consumeNativeSharedUrl().then((url) => {
      if (url) openWithSharedUrl(url);
    });
    const unsubShare = subscribeNativeSharedUrl(openWithSharedUrl);

    // Silent weekly yt-dlp update so YouTube/Instagram downloads stay working without APK updates
    void idbGetPref<number>("ytdlp_last_updated_at")
      .then((lastAt) => {
        const weekMs = 7 * 24 * 60 * 60 * 1000;
        if (!lastAt || Date.now() - lastAt > weekMs) {
          void updateNativeYtDlpSilently().then((ok) => {
            if (ok) void idbSetPref("ytdlp_last_updated_at", Date.now());
          });
        }
      })
      .catch(() => undefined);

    return () => {
      unsubShare();
    };
  }, [cloud.userUid, runtime.kind]);

  useEffect(() => {
    if (needsInteractiveGate) {
      setLoaderPhase((prev) => (prev === "playing" || prev === "cycle-done" ? "paused" : prev));
      return;
    }

    if (loaderPhase === "paused") {
      setLoaderKey((prev) => prev + 1);
      setLoaderPhase("playing");
      return;
    }

    if (loaderPhase === "cycle-done" && cloud.authReady && !isOtaChecking) {
      setLoaderPhase("fading");
    }
  }, [needsInteractiveGate, loaderPhase, cloud.authReady, isOtaChecking]);

  useEffect(() => {
    if (loaderPhase !== "playing") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const reducedTimer = window.setTimeout(() => handleLoaderCycleComplete(), 500);
      return () => window.clearTimeout(reducedTimer);
    }
    return undefined;
  }, [loaderPhase, handleLoaderCycleComplete]);

  useEffect(() => {
    if (loaderPhase !== "fading") return;
    const doneTimer = window.setTimeout(() => {
      setLoaderPhase("hidden");
    }, 340);
    return () => window.clearTimeout(doneTimer);
  }, [loaderPhase]);

  useEffect(() => {
    document.documentElement.dataset.runtime = runtime.kind;
  }, [runtime.kind]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = theme === "dark" ? "#141413" : "#F7F7F5";
    }
    void window.malikDesktop?.window?.setThemeOverlay(theme);
  }, [theme]);

  const persistTheme = useCallback((nextTheme: ThemeMode) => {
    void ecosystemServices.db.setPref("theme", nextTheme);
  }, []);

  const triggerThemeToggle = useCallback(
    (originEl?: HTMLElement | null) => {
      const nextTheme: ThemeMode = theme === "light" ? "dark" : "light";
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };

      persistTheme(nextTheme);

      if (!doc.startViewTransition || reducedMotion) {
        setTheme(nextTheme);
        return;
      }

      const anchor = originEl ?? (document.querySelector(".theme-toggle-btn") as HTMLElement | null);
      const rect = anchor?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 32;
      const y = rect ? rect.top + rect.height / 2 : 32;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          document.documentElement.dataset.theme = nextTheme;
          setTheme(nextTheme);
        });
      });

      void transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxRadius}px at ${x}px ${y}px)`
            ]
          },
          {
            duration: 520,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)"
          }
        );
      });
    },
    [theme, persistTheme]
  );

  function handleToggleTheme(event: MouseEvent<HTMLButtonElement>) {
    triggerThemeToggle(event.currentTarget);
  }

  // Sync live changes emitted by the Settings app
  useEffect(() => {
    function onSetTheme(e: Event) {
      const next = (e as CustomEvent<ThemeMode>).detail;
      if ((next === "light" || next === "dark") && next !== theme) {
        triggerThemeToggle();
      }
    }
    function onSetTransitions(e: Event) {
      setTransitionsEnabled(Boolean((e as CustomEvent<boolean>).detail));
    }
    function onSetSidebar(e: Event) {
      setSidebarOpen(Boolean((e as CustomEvent<boolean>).detail));
    }
    function onShortcutsChanged(e: Event) {
      const next = (e as CustomEvent<Partial<ShortcutMap>>).detail;
      setShortcutsSnapshot(next);
    }
    function onOpenCommandPalette() {
      if (runtime.kind === "mobile" || !isAuthenticated || isOtaDownloading) return;
      setCommandOpen((prev) => !prev);
    }
    window.addEventListener("malik:set-theme", onSetTheme);
    window.addEventListener("malik:set-transitions", onSetTransitions);
    window.addEventListener("malik:set-sidebar", onSetSidebar);
    window.addEventListener("malik:shortcuts-changed", onShortcutsChanged);
    window.addEventListener("malik:open-command-palette", onOpenCommandPalette);
    return () => {
      window.removeEventListener("malik:set-theme", onSetTheme);
      window.removeEventListener("malik:set-transitions", onSetTransitions);
      window.removeEventListener("malik:set-sidebar", onSetSidebar);
      window.removeEventListener("malik:shortcuts-changed", onShortcutsChanged);
      window.removeEventListener("malik:open-command-palette", onOpenCommandPalette);
    };
  }, [theme, triggerThemeToggle, isAuthenticated, isOtaDownloading, runtime.kind]);

  // Global ecosystem shortcuts (fully customizable via Settings -> Klavye Kısayolları)
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    function handleKeyDown(event: KeyboardEvent) {
      const hasOpenOverlay = Boolean(
        document.documentElement.dataset.overlayLock === "true" ||
          document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      );

      if (runtime.kind !== "mobile" && matchesShortcut(event, shortcuts.commandPalette)) {
        if (!commandOpen && hasOpenOverlay) return;
        event.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (matchesShortcut(event, shortcuts.openShortcuts)) {
        if (!shortcutsModalOpen && hasOpenOverlay) return;
        if (isTyping && shortcuts.openShortcuts.length === 1) return;
        event.preventDefault();
        setShortcutsModalOpen((prev) => !prev);
        return;
      }

      if (hasOpenOverlay) return;

      if (matchesShortcut(event, shortcuts.goHub)) {
        if (isTyping && shortcuts.goHub.length === 1) return;
        event.preventDefault();
        openHub();
        return;
      }

      if (matchesShortcut(event, shortcuts.openSettings)) {
        if (isTyping && shortcuts.openSettings.length === 1) return;
        event.preventDefault();
        openApp("settings");
        return;
      }

      if (matchesShortcut(event, shortcuts.openUiKit)) {
        if (isTyping && shortcuts.openUiKit.length === 1) return;
        event.preventDefault();
        openApp("ui-kit");
        return;
      }

      if (matchesShortcut(event, shortcuts.toggleTheme)) {
        if (isTyping && shortcuts.toggleTheme.length === 1) return;
        event.preventDefault();
        triggerThemeToggle();
        return;
      }

      if (event.altKey && !event.ctrlKey && !event.metaKey && /^[1-9]$/.test(event.key)) {
        const targetApp = hubApps[Number(event.key) - 1];
        if (targetApp) {
          event.preventDefault();
          openApp(targetApp.id);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAuthenticated, hubApps, commandOpen, shortcutsModalOpen, shortcuts, openHub, openApp, triggerThemeToggle]);

  const commandItems = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: "nav:hub",
        label: "Anasayfa (Hub)",
        description: "Tüm uygulamalara dön",
        group: "Uygulamalar",
        keywords: ["home", "hub", "başlangıç", "anasayfa"],
        icon: <Home size={15} strokeWidth={1.75} />,
        shortcut: formatShortcutLabel(shortcuts.goHub),
        onSelect: openHub
      }
    ];

    apps.forEach((app) => {
      if (isAppDisabledOnRuntime(app, runtime)) return;
      const hubIdx = hubApps.findIndex((h) => h.id === app.id);
      list.push({
        id: `app:${app.id}`,
        label: app.name,
        description: app.description,
        group: app.kind === "tool" ? "Araçlar & Kod" : "Uygulamalar",
        keywords: [app.id, app.subtitle ?? "", app.kind === "tool" ? "kod araç makro" : ""],
        icon: app.icon,
        shortcut: hubIdx >= 0 && hubIdx < 9 ? `Alt+${hubIdx + 1}` : undefined,
        onSelect: () => openApp(app.id)
      });

      for (const section of app.navSections) {
        for (const item of section.items) {
          list.push({
            id: `route:${app.id}:${item.id}`,
            label: `${app.name} → ${item.label}`,
            description: item.description,
            group: "Sayfalar",
            keywords: [app.name, section.label, item.label, item.id],
            icon: item.icon,
            onSelect: () => openApp(app.id, item.id)
          });
        }
      }
    });

    list.push(
      {
        id: "cmd:theme",
        label: theme === "dark" ? "Açık Temaya Geç" : "Karanlık Temaya Geç",
        description: "Görünüm modunu anında değiştir",
        group: "Ekosistem",
        keywords: ["tema", "dark", "light", "karanlık", "aydınlık"],
        shortcut: formatShortcutLabel(shortcuts.toggleTheme),
        onSelect: () => triggerThemeToggle()
      },
      {
        id: "cmd:settings",
        label: "Ekosistem Ayarları",
        description: "Görünüm, veritabanı, yedekleme ve sistem tercihleri",
        group: "Ekosistem",
        keywords: ["ayarlar", "sqlite", "yedek", "backup", "veritabanı"],
        icon: <Settings size={15} strokeWidth={1.75} />,
        shortcut: formatShortcutLabel(shortcuts.openSettings),
        onSelect: () => openApp("settings")
      },
      {
        id: "cmd:ui-kit",
        label: "UI Kit (Tasarım Sistemi)",
        description: "Ortak @malik/ui bileşen kütüphanesi sergisi",
        group: "Ekosistem",
        keywords: ["ui", "kit", "tasarım", "bileşen", "component"],
        shortcut: formatShortcutLabel(shortcuts.openUiKit),
        onSelect: () => openApp("ui-kit")
      },
      {
        id: "cmd:shortcuts",
        label: "Klavye Kısayolları",
        description: "Tüm sistem kısayollarını görüntüle",
        group: "Ekosistem",
        keywords: ["kısayol", "klavye", "shortcut"],
        shortcut: formatShortcutLabel(shortcuts.openShortcuts),
        onSelect: () => setShortcutsModalOpen(true)
      }
    );

    if (activeApp) {
      list.push({
        id: "cmd:sidebar",
        label: sidebarOpen ? "Kenar Çubuğunu Gizle" : "Kenar Çubuğunu Göster",
        group: "Ekosistem",
        keywords: ["sidebar", "menü", "kenar"],
        onSelect: () => handleSidebarOpenChange(!sidebarOpen)
      });
    }

    return list;
  }, [apps, hubApps, activeApp, runtime, theme, sidebarOpen, shortcuts, openHub, openApp, triggerThemeToggle, handleSidebarOpenChange]);

  const showBootSplash =
    !needsInteractiveGate &&
    (loaderPhase === "playing" || loaderPhase === "cycle-done" || loaderPhase === "fading");

  return (
    <ToastProvider>
      <ConfirmProvider>
      {runtime.kind === "desktop" && <DesktopTitlebar />}
      {runtime.kind === "mobile" && (
        <>
          <div className="mobile-status-scrim" aria-hidden="true" />
          <div className="mobile-nav-scrim" aria-hidden="true" />
        </>
      )}
      {showBootSplash && (
        <div className={`app-boot-splash ${loaderPhase === "fading" ? "is-fading" : ""}`}>
          <LogoLoader
            key={loaderKey}
            size={108}
            loop={false}
            onComplete={handleLoaderCycleComplete}
          />
        </div>
      )}
      <OverlayScrollbar />

      {isOtaDownloading ? (
        <MobileOtaGateView ota={ota} />
      ) : !cloud.authReady || isOtaChecking ? null : !isAuthenticated ? (
        <AuthGateView theme={theme} onToggleTheme={handleToggleTheme} />
      ) : activeApp ? (
        <AppHost
          key={activeApp.id}
          app={activeApp}
          allApps={apps}
          routeId={location.routeId}
          runtime={runtime}
          theme={theme}
          onSelectApp={(id) => openApp(id)}
          onNavigateRoute={(nextRoute) => openApp(activeApp.id, nextRoute)}
          onBackToHub={openHub}
          onToggleTheme={handleToggleTheme}
          onOpenShortcuts={() => setShortcutsModalOpen(true)}
          onOpenSettings={() => openApp("settings")}
          sidebarOpen={sidebarOpen}
          onSidebarOpenChange={handleSidebarOpenChange}
          collapsedSections={navCollapsed[activeApp.id] ?? {}}
          onToggleSection={(sectionId) => handleToggleSection(activeApp.id, sectionId)}
        />
      ) : (
        <HubView
          apps={apps}
          theme={theme}
          onSelectApp={(id, routeId) => openApp(id, routeId)}
          onToggleTheme={handleToggleTheme}
          onOpenSettings={() => openApp("settings")}
          onOpenShortcuts={() => setShortcutsModalOpen(true)}
        />
      )}

      {isAuthenticated && !isOtaDownloading && (
        <>
          {runtime.kind !== "mobile" && (
            <CommandPalette
              open={commandOpen}
              onClose={() => setCommandOpen(false)}
              items={commandItems}
            />
          )}

          <ShortcutsModal
            open={shortcutsModalOpen}
            onClose={() => setShortcutsModalOpen(false)}
            onCustomize={() => openApp("settings", "shortcuts")}
          />

          {activeToolApp?.renderModal?.({
            open: true,
            onClose: () => setActiveToolId(null),
            openApp: (appId, routeId) => {
              setActiveToolId(null);
              openApp(appId, routeId);
            },
            ctx: {
              appId: activeToolApp.id,
              routeId: activeToolApp.defaultRoute,
              navigate: () => undefined,
              goToHub: () => {
                setActiveToolId(null);
                openHub();
              },
              runtime,
              services: ecosystemServices
            }
          })}
        </>
      )}

      {!isOnline && !offlineDismissed && !isOtaDownloading && (
        <div className="panel app-offline-pill" role="status" aria-live="polite">
          <WifiOff size={14} strokeWidth={1.85} className="app-offline-icon" aria-hidden="true" />
          <span className="app-update-text">Çevrimdışı mod — yerel önbellekten çalışıyor</span>
          <button
            type="button"
            className="app-update-close"
            onClick={() => setOfflineDismissed(true)}
            aria-label="Çevrimdışı bildirimini kapat"
          >
            <X size={12} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      {updateBanner && (
        <div className="panel app-update-pill" role="status" aria-live="polite">
          <span className="status-dot dot-online" aria-hidden="true" />
          <span className="app-update-text">{updateBanner.label}</span>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              if (updateBanner.kind === "pwa") {
                applyPwaUpdate();
              } else if (updateBanner.kind === "desktop") {
                void window.malikDesktop?.updater?.install();
              } else if (updateBanner.kind === "mobile") {
                void applyPendingMobileOta();
              } else if (updateBanner.url) {
                window.open(updateBanner.url, "_blank", "noopener,noreferrer");
              }
            }}
          >
            {updateBanner.actionLabel}
          </Button>
          <button
            type="button"
            className="app-update-close"
            onClick={() => setUpdateBanner(null)}
            aria-label="Bildirimi kapat"
          >
            <X size={12} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}
      </ConfirmProvider>
    </ToastProvider>
  );
}
