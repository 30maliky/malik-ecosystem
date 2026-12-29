import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type MouseEvent
} from "react";
import type { ThemeMode } from "@malik/shared";
import { Modal } from "@malik/ui";
import { Settings } from "lucide-react";
import { navigateTo } from "../../core/router";
import { ecosystemServices } from "../../core/services";
import { matchesShortcut, useShortcuts } from "../../core/shortcuts";
import type { AppRuntimeContext, EcosystemAppDefinition } from "../../core/types";
import type { ClientRuntime } from "../../lib/runtime";
import { ErrorBoundary } from "../ErrorBoundary";
import { AppShell } from "./AppShell";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

interface AppHostProps {
  app: EcosystemAppDefinition;
  allApps: EcosystemAppDefinition[];
  routeId: string | null;
  runtime: ClientRuntime;
  theme: ThemeMode;
  onSelectApp: (appId: string) => void;
  onNavigateRoute: (nextRoute: string) => void;
  onBackToHub: () => void;
  onToggleTheme: (event: MouseEvent<HTMLButtonElement>) => void;
  onOpenShortcuts: () => void;
  sidebarOpen: boolean;
  onSidebarOpenChange: (next: boolean) => void;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (sectionId: string) => void;
}

/**
 * Prevents jarring "Modül yükleniyor..." flashes on fast local chunk loads.
 * Renders nothing for the first 180ms; only shows a clean skeleton if a chunk genuinely takes longer.
 */
function DelayedPageFallback() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="app-page-skeleton" aria-busy="true" aria-label="Sayfa hazırlanıyor">
      <div className="app-page-skeleton-bar" style={{ width: "28%", height: 18 }} />
      <div className="app-page-skeleton-bar" style={{ width: "62%" }} />
      <div className="app-page-skeleton-bar" style={{ width: "44%" }} />
    </div>
  );
}

/**
 * Wraps any EcosystemAppDefinition in the unified AppShell + Sidebar + Topbar,
 * driven by the Hash URL router (`#/<appId>/<routeId>`) and local SQLite preferences.
 */
export function AppHost({
  app,
  allApps,
  routeId,
  runtime,
  theme,
  onSelectApp,
  onNavigateRoute,
  onBackToHub,
  onToggleTheme,
  onOpenShortcuts,
  sidebarOpen,
  onSidebarOpenChange,
  collapsedSections,
  onToggleSection
}: AppHostProps) {
  const liveNavSections = app.useNavSections ? app.useNavSections() : app.navSections;

  const orderedRoutes = useMemo(
    () => liveNavSections.flatMap((section) => section.items.map((item) => item.id)),
    [liveNavSections]
  );

  const activeRoute =
    routeId && orderedRoutes.includes(routeId) ? routeId : app.defaultRoute;

  // Normalize URL if opened via `/<appId>` without a route segment
  useEffect(() => {
    if (routeId !== activeRoute) {
      navigateTo(app.id, activeRoute, true);
    }
  }, [app.id, routeId, activeRoute]);

  const [searchQuery, setSearchQuery] = useState("");
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [isRoutePending, startRouteTransition] = useTransition();
  const shortcuts = useShortcuts();
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSettingsModalOpen(false);
  }, [app.id]);

  useEffect(() => {
    if (!app.renderSettingsPage) return;
    function onOpenAppSettings(e: Event) {
      const targetId = (e as CustomEvent<string | undefined>).detail;
      if (!targetId || targetId === app.id) {
        setSettingsModalOpen(true);
      }
    }
    window.addEventListener("malik:open-app-settings", onOpenAppSettings);
    return () => window.removeEventListener("malik:open-app-settings", onOpenAppSettings);
  }, [app.id, app.renderSettingsPage]);

  // Warm up all lazy page chunks of the active Hub in the background so route switches are instant
  useEffect(() => {
    if (!app.preloadPages) return;
    const idleWindow = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleWindow.requestIdleCallback) {
      const id = idleWindow.requestIdleCallback(() => app.preloadPages?.(), { timeout: 600 });
      return () => idleWindow.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => app.preloadPages?.(), 120);
    return () => window.clearTimeout(timer);
  }, [app]);

  const toggleSidebar = useCallback(
    (next?: boolean) => {
      onSidebarOpenChange(typeof next === "boolean" ? next : !sidebarOpen);
    },
    [onSidebarOpenChange, sidebarOpen]
  );

  const handleSelectRoute = useCallback(
    (nextRoute: string) => {
      startRouteTransition(() => {
        onNavigateRoute(nextRoute);
      });
      if (window.innerWidth <= 860) {
        onSidebarOpenChange(false);
      }
    },
    [onNavigateRoute, onSidebarOpenChange, startRouteTransition]
  );

  // Per-app keyboard shortcuts (Sidebar toggle, quick search, route up/down)
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (isTyping) return;
      if (
        document.documentElement.dataset.overlayLock === "true" ||
        document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      ) {
        return;
      }

      if (matchesShortcut(event, shortcuts.focusSearch)) {
        event.preventDefault();
        toggleSidebar(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if (event.defaultPrevented) return;
      if (document.documentElement.dataset.studySession === "true") return;

      if (matchesShortcut(event, shortcuts.sidebarOpen)) {
        const insideInteractive = Boolean(
          target?.closest('.ui-select-root, [role="listbox"], [role="slider"], [role="tablist"]')
        );
        if (insideInteractive) return;
        event.preventDefault();
        toggleSidebar(true);
        return;
      }

      if (matchesShortcut(event, shortcuts.sidebarClose)) {
        const insideInteractive = Boolean(
          target?.closest('.ui-select-root, [role="listbox"], [role="slider"], [role="tablist"]')
        );
        if (insideInteractive) return;
        event.preventDefault();
        toggleSidebar(false);
        return;
      }

      if (matchesShortcut(event, shortcuts.routePrev) || matchesShortcut(event, shortcuts.routeNext)) {
        const insideInteractive = Boolean(
          target?.closest('.ui-select-root, [role="listbox"], [role="slider"]')
        );
        if (insideInteractive) return;
        event.preventDefault();
        const isPrev = matchesShortcut(event, shortcuts.routePrev);
        const idx = orderedRoutes.indexOf(activeRoute);
        const currentIdx = idx === -1 ? 0 : idx;
        const nextIdx = isPrev
          ? Math.max(0, currentIdx - 1)
          : Math.min(orderedRoutes.length - 1, currentIdx + 1);
        const targetRoute = orderedRoutes[nextIdx];
        if (targetRoute && targetRoute !== activeRoute) {
          handleSelectRoute(targetRoute);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [orderedRoutes, activeRoute, shortcuts, handleSelectRoute, toggleSidebar]);

  const ctx = useMemo<AppRuntimeContext>(
    () => ({
      appId: app.id,
      routeId: activeRoute,
      navigate: handleSelectRoute,
      goToHub: onBackToHub,
      runtime,
      services: ecosystemServices
    }),
    [app.id, activeRoute, handleSelectRoute, onBackToHub, runtime]
  );

  return (
    <AppShell
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => onSidebarOpenChange(false)}
      sidebar={
        <Sidebar
          key={app.id}
          app={app}
          navSections={liveNavSections}
          allApps={allApps}
          activeRoute={activeRoute}
          onSelectApp={onSelectApp}
          onSelectRoute={handleSelectRoute}
          onCloseMobile={() => onSidebarOpenChange(false)}
          onBackToHub={onBackToHub}
          onOpenShortcuts={onOpenShortcuts}
          onOpenAppSettings={
            app.renderSettingsPage
              ? () => {
                  if (window.innerWidth <= 860) {
                    onSidebarOpenChange(false);
                  }
                  setSettingsModalOpen(true);
                }
              : undefined
          }
          customBottom={app.renderSidebarBottom?.(ctx)}
          collapsedSections={collapsedSections}
          onToggleSection={onToggleSection}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
          runtime={runtime}
        />
      }
      topbar={
        <Topbar
          middle={app.renderTopbarMiddle?.(activeRoute, ctx)}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => toggleSidebar()}
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
      }
    >
      {isRoutePending && <div className="app-route-progress" aria-hidden="true" />}
      <ErrorBoundary resetKey={`${app.id}:${activeRoute}`}>
        <Suspense fallback={<DelayedPageFallback />}>
          {app.renderPage(activeRoute, ctx)}
        </Suspense>
      </ErrorBoundary>

      {app.renderSettingsPage && (
        <Modal
          open={settingsModalOpen}
          onClose={() => setSettingsModalOpen(false)}
          title={`${app.name} Ayarları`}
          icon={<Settings size={16} strokeWidth={1.8} />}
          maxWidth={560}
        >
          {app.renderSettingsPage(ctx)}
        </Modal>
      )}
    </AppShell>
  );
}
