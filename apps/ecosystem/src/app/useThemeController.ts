import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { applyThemeCssVars, themes, type ThemeMode } from "@malik/shared";
import { ecosystemServices } from "../core/services";

interface ViewTransitionHandle {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
}

export function getInitialTheme(): ThemeMode {
  if (window.malikDesktop?.initialTheme === "light") return "light";
  return "dark";
}

function syncThemeDom(nextTheme: ThemeMode): void {
  const root = document.documentElement;
  root.dataset.theme = nextTheme;
  applyThemeCssVars(nextTheme, root);

  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.content = themes[nextTheme].canvas;
  }
}

/**
 * Tek kaynaklı (`@malik/shared`) tema denetleyicisi:
 * DOM `data-theme` + CSS token'ları + `theme-color` + Electron nativeTheme
 * senkronizasyonunu ve yarış-koşulsuz (race-free) çift yönlü View Transition geçişini yönetir.
 */
export function useThemeController() {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);
  const themeRef = useRef<ThemeMode>(theme);
  const activeTransitionRef = useRef<ViewTransitionHandle | null>(null);
  const isTransitioningRef = useRef(false);
  const transitionSeqRef = useRef(0);

  const setTheme = useCallback((next: ThemeMode) => {
    themeRef.current = next;
    setThemeState(next);
  }, []);

  useEffect(() => {
    themeRef.current = theme;
    syncThemeDom(theme);
    // Do not call nativeTheme/setBackgroundColor mid-ViewTransition — it invalidates Chromium's GPU snapshot!
    if (!isTransitioningRef.current) {
      void window.malikDesktop?.window?.setThemeOverlay(theme);
    }
  }, [theme]);

  const persistTheme = useCallback((nextTheme: ThemeMode) => {
    void ecosystemServices.db.setPref("theme", nextTheme);
  }, []);

  const triggerThemeToggle = useCallback(
    (_originEl?: HTMLElement | null) => {
      const nextTheme: ThemeMode = themeRef.current === "light" ? "dark" : "light";
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => ViewTransitionHandle;
      };

      themeRef.current = nextTheme;
      persistTheme(nextTheme);

      if (!doc.startViewTransition || reducedMotion) {
        syncThemeDom(nextTheme);
        setThemeState(nextTheme);
        void window.malikDesktop?.window?.setThemeOverlay(nextTheme);
        return;
      }

      // Cancel any in-flight transition cleanly so rapid spam-clicks never race or glitch
      if (activeTransitionRef.current) {
        try {
          activeTransitionRef.current.skipTransition?.();
        } catch {
          // ignore already-finished transition
        }
        activeTransitionRef.current = null;
      }

      const seq = ++transitionSeqRef.current;
      isTransitioningRef.current = true;

      let transition: ViewTransitionHandle;
      try {
        transition = doc.startViewTransition(() => {
          flushSync(() => {
            syncThemeDom(nextTheme);
            setThemeState(nextTheme);
          });
        });
      } catch {
        isTransitioningRef.current = false;
        syncThemeDom(nextTheme);
        setThemeState(nextTheme);
        void window.malikDesktop?.window?.setThemeOverlay(nextTheme);
        return;
      }

      activeTransitionRef.current = transition;
      void transition.ready.catch(() => undefined);

      void transition.finished
        .catch(() => undefined)
        .finally(() => {
          if (transitionSeqRef.current === seq) {
            isTransitioningRef.current = false;
            activeTransitionRef.current = null;
            void window.malikDesktop?.window?.setThemeOverlay(nextTheme);
          }
        });
    },
    [persistTheme]
  );

  const handleToggleTheme = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      triggerThemeToggle(event.currentTarget);
    },
    [triggerThemeToggle]
  );

  return { theme, setTheme, triggerThemeToggle, handleToggleTheme };
}
