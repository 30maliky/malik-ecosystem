import { useEffect, type ReactNode } from "react";

interface AppShellProps {
  sidebarOpen: boolean;
  onCloseSidebar?: () => void;
  sidebar: ReactNode;
  topbar: ReactNode;
  children: ReactNode;
}

/**
 * Three-part floating App Shell (Sidebar + Topbar + Content).
 * Uses the same smooth horizontal push-slide transition on both Desktop and Mobile:
 * - Desktop (>860px): Sidebar slides into/out of the left edge alongside Content.
 * - Mobile (<=860px): Sidebar slides in at full viewport width, pushing Content off-screen
 *   and locking background scrolling until closed.
 */
export function AppShell({ sidebarOpen, onCloseSidebar, sidebar, topbar, children }: AppShellProps) {
  useEffect(() => {
    function syncBodyLock() {
      const isMobile = window.innerWidth <= 860;
      document.body.style.overflow = isMobile && sidebarOpen ? "hidden" : "";
    }

    syncBodyLock();
    window.addEventListener("resize", syncBodyLock);
    return () => {
      window.removeEventListener("resize", syncBodyLock);
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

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
