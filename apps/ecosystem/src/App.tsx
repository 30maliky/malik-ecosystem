import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ThemeMode } from "@malik/shared";
import { CommandPalette, ConfirmProvider, LogoLoader, Scroll, ToastProvider } from "@malik/ui";
import { AuthGateView } from "./components/auth/AuthGateView";
import { HubView } from "./components/hub/HubView";
import { AppHost } from "./components/layout/AppHost";
import { DesktopTitlebar } from "./components/layout/DesktopTitlebar";
import { ShortcutsModal } from "./components/layout/SystemModals";
import { initCloudSync, useCloudSyncState } from "./core/cloudSync";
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
import { setShortcutsSnapshot, useShortcuts, type ShortcutMap } from "./core/shortcuts";
import { initDesktopUpdate, initMobileOta, useMobileOtaState } from "./lib/mobileOta";
import { getClientRuntime } from "./lib/runtime";
import { registerPwaServiceWorker } from "./lib/updater";
import { DesktopBrowserAuthBridge } from "./app/DesktopBrowserAuthBridge";
import { DesktopOnboardingWizard } from "./app/DesktopOnboardingWizard";
import { MobileOtaGateView } from "./app/MobileOtaGateView";
import { StatusBanners, type UpdateBannerData } from "./app/StatusBanners";
import { useThemeController } from "./app/useThemeController";
import { useBootLoader } from "./app/useBootLoader";
import { useGlobalShortcuts } from "./app/useGlobalShortcuts";
import { useCommandItems } from "./app/useCommandItems";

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
  const previewOnboarding = useMemo(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("previewOnboarding") === "1";
  }, []);
  const [previewDismissed, setPreviewDismissed] = useState(false);
  const [onboardingChecked, setOnboardingChecked] = useState(
    runtime.kind !== "desktop" && runtime.kind !== "mobile"
  );
  const [onboardingDone, setOnboardingDone] = useState(true);
  const needsOnboarding =
    (previewOnboarding && !previewDismissed) ||
    ((runtime.kind === "desktop" || runtime.kind === "mobile") &&
      onboardingChecked &&
      !onboardingDone);
  const needsAuthGate = !needsOnboarding && cloud.authReady && !isAuthenticated;
  const needsInteractiveGate = isOtaDownloading || needsOnboarding || needsAuthGate;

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
  const [transitionsEnabled, setTransitionsEnabled] = useState(true);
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
    isOtaChecking,
    transitionsEnabled
  });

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

    void ecosystemServices.db.getPref<boolean>("transitions-enabled").then((saved) => {
      if (typeof saved === "boolean") setTransitionsEnabled(saved);
    });

    if (runtime.kind === "desktop" || runtime.kind === "mobile") {
      void Promise.all([
        ecosystemServices.db.getPref<boolean>("onboarding-done"),
        runtime.kind === "desktop"
          ? window.malikDesktop?.updater?.getOtaState?.().catch(() => null)
          : Promise.resolve({ packaged: true })
      ]).then(([done, otaInfo]) => {
        // Show first-run onboarding in packaged desktop .exe and native mobile app
        const isPackagedNative = runtime.kind === "mobile" || Boolean(otaInfo?.packaged);
        setOnboardingDone(done === true || !isPackagedNative);
        setOnboardingChecked(true);
      });
    }

    void ecosystemServices.db
      .getPref<Partial<ShortcutMap>>("custom-shortcuts")
      .then((saved) => setShortcutsSnapshot(saved));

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
      } else if (detail.key === "transitions-enabled" && typeof detail.value === "boolean") {
        setTransitionsEnabled(detail.value);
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
  }, [apps, runtime, setTheme]);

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
      if (target.id !== "settings") {
        void ecosystemServices.db.setPref("last-location", {
          appId: target.id,
          routeId: resolvedRoute
        });
      }
    },
    [handleSidebarOpenChange, location.appId, runtime, triggerTransitionLoader]
  );

  // Update listeners across Web/PWA, Electron Desktop, and Capacitor Mobile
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
    <ToastProvider>
      <ConfirmProvider>
        {runtime.kind === "desktop" && !needsOnboarding && <DesktopTitlebar />}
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
        ) : needsOnboarding ? (
          <DesktopOnboardingWizard
            runtimeKind={runtime.kind}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            previewMode={previewOnboarding && !previewDismissed}
            onComplete={() => {
              if (previewOnboarding) {
                setPreviewDismissed(true);
                const url = new URL(window.location.href);
                url.searchParams.delete("previewOnboarding");
                window.history.replaceState({}, "", url.toString());
              } else {
                setOnboardingDone(true);
              }
            }}
          />
        ) : !cloud.authReady || isOtaChecking || !onboardingChecked ? null : !isAuthenticated ? (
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
