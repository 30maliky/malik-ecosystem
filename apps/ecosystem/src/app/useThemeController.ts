import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { ThemeMode } from "@malik/shared";
import { ecosystemServices } from "../core/services";

export function getInitialTheme(): ThemeMode {
  if (window.malikDesktop?.initialTheme === "dark") return "dark";
  if (window.malikDesktop?.initialTheme === "light") return "light";
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

/**
 * Tema durumunu, DOM `data-theme` / `theme-color` senkronizasyonunu ve
 * View Transition dairesel tema geçiş animasyonunu yönetir.
 */
export function useThemeController() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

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

      const anchor =
        originEl ?? (document.querySelector(".theme-toggle-btn") as HTMLElement | null);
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

  const handleToggleTheme = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      triggerThemeToggle(event.currentTarget);
    },
    [triggerThemeToggle]
  );

  return { theme, setTheme, triggerThemeToggle, handleToggleTheme };
}
