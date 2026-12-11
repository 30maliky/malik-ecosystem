import type { MouseEvent, ReactNode } from "react";
import type { ThemeMode } from "@malik/shared";
import { Tooltip } from "@malik/ui";
import { useShortcuts } from "../../core/shortcuts";

interface TopbarProps {
  /** Optional centered middle slot for app/page-specific controls. */
  middle?: ReactNode;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  theme: ThemeMode;
  onToggleTheme: (event: MouseEvent<HTMLButtonElement>) => void;
}

/**
 * Minimalist three-zone horizontal Topbar (left / middle / right):
 * - left: Sidebar toggle (only)
 * - middle: Optional centered slot provided by the active app
 * - right: Circular-reveal Light/Dark theme toggle (only, pixel-aligned with Hub Topbar)
 */
export function Topbar({
  middle,
  sidebarOpen,
  onToggleSidebar,
  theme,
  onToggleTheme
}: TopbarProps) {
  const shortcuts = useShortcuts();
  return (
    <header className="topbar">
      {/* LEFT */}
      <div className="topbar-left">
        <Tooltip
          content={sidebarOpen ? "Kenar çubuğunu gizle" : "Kenar çubuğunu göster"}
          shortcut={sidebarOpen ? shortcuts.sidebarClose : shortcuts.sidebarOpen}
          placement="bottom"
        >
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? "Kenar çubuğunu gizle" : "Kenar çubuğunu göster"}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="18" height="18">
              <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
              <path d="M7.5 3.5v13" />
            </svg>
          </button>
        </Tooltip>
      </div>

      {/* MIDDLE */}
      <div className="topbar-middle">{middle}</div>

      {/* RIGHT */}
      <div className="topbar-right">
        <Tooltip
          content={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
          shortcut={shortcuts.toggleTheme}
          placement="bottom"
        >
          <button
            type="button"
            className="icon-btn theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
          >
            {theme === "light" ? (
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="18" height="18">
                <circle cx="10" cy="10" r="3.5" />
                <path
                  d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="18" height="18">
                <path d="M15.8 12.2A6.5 6.5 0 017.8 4.2a6.5 6.5 0 108 8z" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </Tooltip>
      </div>
    </header>
  );
}
