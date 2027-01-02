import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ThemeMode } from "@malik/shared";
import { CommandPalette, ConfirmProvider, LogoLoader, Scroll, ToastProvider } from "@malik/ui";
import { AuthGateView } from "./components/auth/AuthGateView";
import { HubView } from "./components/hub/HubView";
import { AppHost } from "./components/layout/AppHost";
import { DesktopTitlebar } from "./components/layout/DesktopTitlebar";
import { ShortcutsModal } from "./components/layout/SystemModals";
import { cloudSync, initCloudSync, useCloudSyncGate } from "./core/cloudSync";
import { subscribeCloudHubContent } from "./core/contentSync";
import { downloaderActions, startDownloaderCloudSync } from "./apps/downloader/store";
import { bootMemoryRuntime } from "./apps/memory/store";
import {
  consumeNativeSharedUrl,
  subscribeNativeSharedUrl,
  updateNativeYtDlpSilently
} from "./lib/nativeBridge";
import { idbGetPref, idbSetPref } from "./core/idbStorage";
import { getAllApps, getAppById, isAppDisabledOnRuntime } from "./core/registry";
import { navigateTo, parseLocation, subscribeLocation, type ParsedLocation } from "./core/router";
import { ecosystemServices } from "./core/services";
import { setShortcutsSnapshot, useShortcuts, type ShortcutMap } from "./core/shortcuts";
import { initDesktopUpdate, initMobileOta, useMobileOtaState } from "./lib/mobileOta";
import { getClientRuntime } from "./lib/runtime";
import { registerPwaServiceWorker } from "./lib/updater";
import { MobileOtaGateView } from "./app/MobileOtaGateView";
import { StatusBanners, type UpdateBannerData } from "./app/StatusBanners";
import { useThemeController } from "./app/useThemeController";
import { useBootLoader } from "./app/useBootLoader";
import { useGlobalShortcuts } from "./app/useGlobalShortcuts";
import { useCommandItems } from "./app/useCommandItems";

export function App() {
  return <EcosystemAppInner />;
}

function EcosystemAppInner() {
  const apps = useMemo(() => getAllApps(), []);
  const hubApps = useMemo(() => apps.filter((app) => !app.hiddenFromHub), [apps]);
  const runtime = useMemo(() => getClientRuntime(), []);
  const cloud = useCloudSyncGate();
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

  const [location, setLocation] = useState<ParsedLocation>(() => parseLocation());
  const { theme, setTheme, triggerThemeToggle, handleToggleTheme } = useThemeController();
  const initialDesktopSidebar =
    typeof window.malikDesktop?.initialSidebarOpen === "boolean"
      ? window.malikDesktop.initialSidebarOpen
      : true;
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    window.innerWidth > 860 ? initialDesktopSidebar : false
  );
  const desktopSidebarPrefRef = useRef<boolean>(initialDesktopSidebar);
  const lastAppIdRef = useRef<string | null>(location.appId);
  const shortcuts = useShortcuts();
  const [navCollapsed, setNavCollapsed] = useState<Record<string, Record<string, boolean>>>({});
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [updateBanner, setUpdateBanner] = useState<UpdateBannerData | null>(null);

  const {
    loaderPhase,
    loaderKey,
    showBootSplash,
    triggerTransitionLoader,
    handleLoaderCycleComplete
  } = useBootLoader({
    needsInteractiveGate,
    authReady: cloud.authReady,
    isOtaChecking
  });

  const activeApp = useMemo(() => {
    const found = getAppById(location.appId);
    return found && found.kind !== "tool" && !isAppDisabledOnRuntime(found, runtime)
      ? found
      : undefined;
  }, [location.appId, runtime]);

  useEffect(() => {
    if (location.appId && !activeApp) {
      navigateTo(null, null, true);
      setLocation({ appId: null, routeId: null });
    }
  }, [location.appId, activeApp]);

  const enabledToolApps = useMemo(
    () =>
      apps.filter(
        (app) => app.kind === "tool" && Boolean(app.renderModal) && !isAppDisabledOnRuntime(app, runtime)
      ),
    [apps, runtime]
  );

  // Preload lazy tool modal chunks on idle so opening any tool card is instant (0ms delay)
  useEffect(() => {
    if (!isAuthenticated || isOtaDownloading) return undefined;
    const timer = window.setTimeout(() => {
      for (const tool of enabledToolApps) {
        tool.preloadPages?.();
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, isOtaDownloading, enabledToolApps]);

  useEffect(() => {
    lastAppIdRef.current = location.appId;
  }, [location.appId]);

  useEffect(() => {
    return subscribeLocation((next) => {
      if (lastAppIdRef.current !== next.appId) {
        triggerTransitionLoader();
      }
      startTransition(() => {
        setLocation(next);
      });
    });
  }, [triggerTransitionLoader]);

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

  // Hydrate theme, sidebar and menu-group preferences once at startup
  useEffect(() => {
    void ecosystemServices.db.getPref<ThemeMode>("theme").then((saved) => {
      if (saved === "light" || saved === "dark") setTheme(saved);
    });

    void ecosystemServices.db.getPref<boolean>("sidebar-open").then((saved) => {
      if (typeof saved === "boolean") {
        desktopSidebarPrefRef.current = saved;
        if (window.innerWidth > 860) setSidebarOpen(saved);
      }
    });

    void ecosystemServices.db
      .getPref<Partial<ShortcutMap>>("custom-shortcuts")
      .then((saved) => setShortcutsSnapshot(saved));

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
        if (saved && typeof saved === "object") merged[id] = saved;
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
      } else if (
        detail.key === "custom-shortcuts" &&
        detail.value &&
        typeof detail.value === "object"
      ) {
        setShortcutsSnapshot(detail.value as Partial<ShortcutMap>);
      }
    }

    window.addEventListener("malik:cloud-pref-updated", handleCloudPrefUpdated);
    return () => window.removeEventListener("malik:cloud-pref-updated", handleCloudPrefUpdated);
  }, [apps, setTheme]);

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
    if (window.innerWidth <= 860) handleSidebarOpenChange(false);
    if (location.appId !== null) triggerTransitionLoader();
    navigateTo(null);
    setLocation({ appId: null, routeId: null });
  }, [handleSidebarOpenChange, location.appId, triggerTransitionLoader]);

  const openApp = useCallback(
    (appId: string, routeId?: string | null) => {
      if (window.innerWidth <= 860) handleSidebarOpenChange(false);
      const target = getAppById(appId);
      if (!target) {
        if (location.appId !== null) triggerTransitionLoader();
        navigateTo(null);
        setLocation({ appId: null, routeId: null });
        return;
      }
      if (isAppDisabledOnRuntime(target, runtime)) return;
      if (target.kind === "tool") {
        setActiveToolId(target.id);
        return;
      }
      const resolvedRoute = routeId ?? target.defaultRoute;
      if (location.appId !== target.id) {
        triggerTransitionLoader();
        target.preloadPages?.();
      }
      navigateTo(target.id, resolvedRoute);
      startTransition(() => {
        setLocation({ appId: target.id, routeId: resolvedRoute });
      });
    },
    [handleSidebarOpenChange, location.appId, runtime, triggerTransitionLoader]
  );

  // Update listeners across Web/PWA, Electron Desktop, and Capacitor Mobile
  useEffect(() => {
    registerPwaServiceWorker(() => {
      setUpdateBanner({
        kind: "pwa",
        label: "Yeni güncelleme hazır",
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
    if (!cloud.userUid) return undefined;
    return subscribeCloudHubContent(cloud.userUid);
  }, [cloud.userUid]);

  useEffect(() => {
    if (!cloud.userUid) return undefined;
    return startDownloaderCloudSync(cloud.userUid, runtime.kind === "desktop");
  }, [cloud.userUid, runtime.kind]);

  // Background cloud clipboard & quick notes runtime + in-app global tool shortcut routing
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const stopMemory = bootMemoryRuntime();
    const unsubQuickOpen = window.malikDesktop?.clipboard?.onQuickOpen?.(({ toolId }) => {
      const resolvedTool = toolId ?? "memory";
      setCommandOpen(false);
      setShortcutsModalOpen(false);
      setActiveToolId((prev) => (prev === resolvedTool ? null : resolvedTool));
    });
    // Mirror any SQLite write from the standalone quick-tool mini-window into Firestore & live stores
    const unsubExternalWrite = window.malikDesktop?.storage?.onExternalWrite?.(
      ({ appId, key }) => {
        void window.malikDesktop?.storage?.read(appId, key).then((val) => {
          if (val !== null && val !== undefined) {
            cloudSync.notifyLocalAppDataWrite(appId, key, val);
          }
          window.dispatchEvent(
            new CustomEvent("malik:cloud-data-updated", { detail: { appId, key } })
          );
        });
      }
    );
    return () => {
      stopMemory();
      unsubQuickOpen?.();
      unsubExternalWrite?.();
    };
  }, [isAuthenticated]);

  // Android Share Target & weekly silent yt-dlp self-update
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
    document.documentElement.dataset.runtime = runtime.kind;
  }, [runtime.kind]);

  // Sync live changes emitted by the Settings app
  useEffect(() => {
    function onSetTheme(e: Event) {
      const next = (e as CustomEvent<ThemeMode>).detail;
      if ((next === "light" || next === "dark") && next !== theme) {
        triggerThemeToggle();
      }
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
    function onTriggerUpdateLoader() {
      triggerTransitionLoader();
    }
    window.addEventListener("malik:set-theme", onSetTheme);
    window.addEventListener("malik:set-sidebar", onSetSidebar);
    window.addEventListener("malik:shortcuts-changed", onShortcutsChanged);
    window.addEventListener("malik:open-command-palette", onOpenCommandPalette);
    window.addEventListener("malik:trigger-update-loader", onTriggerUpdateLoader);
    return () => {
      window.removeEventListener("malik:set-theme", onSetTheme);
      window.removeEventListener("malik:set-sidebar", onSetSidebar);
      window.removeEventListener("malik:shortcuts-changed", onShortcutsChanged);
      window.removeEventListener("malik:open-command-palette", onOpenCommandPalette);
      window.removeEventListener("malik:trigger-update-loader", onTriggerUpdateLoader);
    };
  }, [theme, triggerThemeToggle, triggerTransitionLoader, isAuthenticated, isOtaDownloading, runtime.kind]);

  const toggleCommand = useCallback(() => setCommandOpen((prev) => !prev), []);
  const toggleShortcutsModal = useCallback(() => setShortcutsModalOpen((prev) => !prev), []);
  const toggleThemeDirect = useCallback(() => triggerThemeToggle(), [triggerThemeToggle]);
  const openShortcutsModalDirect = useCallback(() => setShortcutsModalOpen(true), []);
  const toggleSidebarDirect = useCallback(
    () => handleSidebarOpenChange(!sidebarOpen),
    [handleSidebarOpenChange, sidebarOpen]
  );

  useGlobalShortcuts({
    isAuthenticated,
    runtime,
    hubApps,
    shortcuts,
    commandOpen,
    shortcutsModalOpen,
    onToggleCommand: toggleCommand,
    onToggleShortcutsModal: toggleShortcutsModal,
    onOpenHub: openHub,
    onOpenApp: openApp,
    onToggleTheme: toggleThemeDirect
  });

  const commandItems = useCommandItems({
    apps,
    hubApps,
    activeApp,
    runtime,
    theme,
    sidebarOpen,
    shortcuts,
    onOpenHub: openHub,
    onOpenApp: openApp,
    onToggleTheme: toggleThemeDirect,
    onOpenShortcutsModal: openShortcutsModalDirect,
    onToggleSidebar: toggleSidebarDirect
  });

  return (
    <ToastProvider paused={showBootSplash}>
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
        <Scroll mode="window" />

        {isOtaDownloading ? (
          <MobileOtaGateView ota={ota} />
        ) : !cloud.authReady ? null : !isAuthenticated ? (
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
            />

            {enabledToolApps.map((toolApp) => (
              <div key={toolApp.id}>
                {toolApp.renderModal?.({
                  open: activeToolId === toolApp.id,
                  onClose: () => setActiveToolId((prev) => (prev === toolApp.id ? null : prev)),
                  openApp: (appId, routeId) => {
                    setActiveToolId(null);
                    openApp(appId, routeId);
                  },
                  ctx: {
                    appId: toolApp.id,
                    routeId: toolApp.defaultRoute,
                    navigate: () => undefined,
                    goToHub: () => {
                      setActiveToolId(null);
                      openHub();
                    },
                    runtime,
                    services: ecosystemServices
                  }
                })}
              </div>
            ))}
          </>
        )}

        <StatusBanners
          showOffline={!isOnline && !offlineDismissed && !isOtaDownloading}
          onDismissOffline={() => setOfflineDismissed(true)}
          updateBanner={updateBanner}
          onDismissUpdate={() => setUpdateBanner(null)}
        />
      </ConfirmProvider>
    </ToastProvider>
  );
}
