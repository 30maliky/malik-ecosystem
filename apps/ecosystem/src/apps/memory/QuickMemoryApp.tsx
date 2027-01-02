import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { applyThemeCssVars, type ThemeMode } from "@malik/shared";
import { ConfirmProvider, ToastProvider } from "@malik/ui";
import { ecosystemServices } from "../../core/services";
import { getClientRuntime } from "../../lib/runtime";
import { MemoryModal } from "./MemoryModal";
import { bootMemoryRuntime, hydrateMemoryVault } from "./store";

type QuickToolId = "memory" | "downloader" | "drop" | "macro";

const loadDownloaderModal = () => import("../downloader/DownloaderModal");
const loadDropModal = () => import("../drop/DropModal");
const loadMacroModal = () => import("../macro/MacroModal");

const DownloaderModal = lazy(() =>
  loadDownloaderModal().then((m) => ({ default: m.DownloaderModal }))
);
const DropModal = lazy(() => loadDropModal().then((m) => ({ default: m.DropModal })));
const MacroModal = lazy(() => loadMacroModal().then((m) => ({ default: m.MacroModal })));

function applyQuickTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  root.dataset.theme = mode;
  applyThemeCssVars(mode, root);
}

/**
 * Bağımsız, şeffaf ve çerçevesiz global kısayol mini penceresi:
 * - Ctrl+Alt+Z -> Fare Makrosu
 * - Ctrl+Alt+X -> Hızlı İndirici
 * - Ctrl+Alt+C -> Yerel Aktarım (Drop)
 * - Ctrl+Alt+V -> Hafıza (Pano & Aklımdakiler)
 * Ana Malik penceresini açmadan yalnızca istenen aracı pürüzsüz giriş/çıkış animasyonuyla gösterir.
 */
export function QuickMemoryApp() {
  const runtime = getClientRuntime();
  const [activeTool, setActiveTool] = useState<QuickToolId | null>(null);
  const [open, setOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finishHide = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    void window.malikDesktop?.clipboard?.hideQuickWindow?.();
  }, []);

  const requestClose = useCallback(() => {
    setOpen(false);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    // Modal-based tools (downloader/drop/macro) play 180ms ui-modal-out before hiding native window
    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      void window.malikDesktop?.clipboard?.hideQuickWindow?.();
    }, 190);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.quickMemory = "true";
    const initial: ThemeMode = window.malikDesktop?.initialTheme === "light" ? "light" : "dark";
    applyQuickTheme(initial);

    void window.malikDesktop?.db?.getPref<ThemeMode>("theme").then((saved) => {
      if (saved === "light" || saved === "dark") applyQuickTheme(saved);
    });
    const unsubTheme = window.malikDesktop?.window?.onThemeChanged?.((next) => {
      applyQuickTheme(next);
    });

    const stopMemory = bootMemoryRuntime();

    // Preload lazy tool modal chunks on idle so first Ctrl+Alt+Z/X/C opens with zero empty flash
    const preloadTimer = window.setTimeout(() => {
      void loadDownloaderModal();
      void loadDropModal();
      void loadMacroModal();
    }, 250);

    const unsubShow = window.malikDesktop?.clipboard?.onQuickShow?.(({ toolId }) => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (toolId === "memory") {
        void hydrateMemoryVault();
      }
      setActiveTool(toolId);
      setOpen(true);
      setFocusTick((n) => n + 1);
    });

    const unsubHide = window.malikDesktop?.clipboard?.onQuickHide?.(() => {
      requestClose();
    });

    return () => {
      window.clearTimeout(preloadTimer);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      delete document.documentElement.dataset.quickMemory;
      unsubTheme?.();
      unsubShow?.();
      unsubHide?.();
      stopMemory();
    };
  }, [requestClose]);

  const sharedModalProps = {
    open,
    onClose: requestClose,
    openApp: () => requestClose(),
    ctx: {
      appId: activeTool ?? "memory",
      routeId: "modal",
      navigate: () => undefined,
      goToHub: requestClose,
      runtime,
      services: ecosystemServices
    }
  };

  return (
    <ToastProvider>
      <ConfirmProvider>
        <MemoryModal
          open={open && activeTool === "memory"}
          standalone={true}
          focusTick={focusTick}
          onClose={requestClose}
          onExitComplete={() => {
            if (!open && activeTool === "memory") finishHide();
          }}
        />

        <Suspense fallback={null}>
          {activeTool === "downloader" && <DownloaderModal {...sharedModalProps} />}
          {activeTool === "drop" && <DropModal {...sharedModalProps} />}
          {activeTool === "macro" && <MacroModal {...sharedModalProps} />}
        </Suspense>
      </ConfirmProvider>
    </ToastProvider>
  );
}
