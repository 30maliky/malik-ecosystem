import type { MouseEvent, ReactNode } from "react";
import { Moon, PanelLeft, Sun } from "lucide-react";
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
            <PanelLeft size={18} strokeWidth={1.7} aria-hidden="true" />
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
              <Sun size={18} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              <Moon size={18} strokeWidth={1.7} aria-hidden="true" />
            )}
          </button>
        </Tooltip>
      </div>
    </header>
  );
}
