import { useEffect, useState, type ReactNode } from "react";
import { useBodyScrollLock } from "@malik/ui";

interface AppShellProps {
  sidebarOpen: boolean;
  onCloseSidebar?: () => void;
  sidebar: ReactNode;
  topbar: ReactNode;
  children: ReactNode;
}

/**
 * Three-part floating App Shell (Sidebar + Topbar + Content).
 * - Desktop (>860px): Sidebar slides into/out of the left edge alongside Content.
 * - Mobile (<=860px): Fixed slide-over drawer with ref-counted background scroll lock.
 */
export function AppShell({ sidebarOpen, onCloseSidebar, sidebar, topbar, children }: AppShellProps) {
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth <= 860 : false
  );

  useEffect(() => {
    function onResize() {
      setIsMobileViewport(window.innerWidth <= 860);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useBodyScrollLock(isMobileViewport && sidebarOpen);

  return (
    <div className={`app-shell ${sidebarOpen ? "sidebar-open" : "sidebar-collapsed"}`}>
      <div
        className="shell-sidebar"
        aria-hidden={!sidebarOpen}
        onClick={(e) => {
          if (e.target === e.currentTarget && onCloseSidebar) {
            onCloseSidebar();
          }
        }}
      >
        <div className="shell-sidebar-inner">{sidebar}</div>
      </div>

      <div className="shell-main">
        <div className="shell-topbar">{topbar}</div>
        <main className="shell-content">{children}</main>
      </div>
    </div>
  );
}
