import { useEffect, useState } from "react";
import { Tooltip } from "@malik/ui";

/**
 * 100% custom Malik Design System frameless desktop titlebar (32px).
 * Provides a clean drag region and custom minimize, maximize/restore, and close controls.
 */
export function DesktopTitlebar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const winApi = window.malikDesktop?.window;
    if (!winApi) return;

    void winApi.isMaximized().then(setMaximized);
    return winApi.onMaximizedChange(setMaximized);
  }, []);

  const winApi = window.malikDesktop?.window;

  return (
    <div className="desktop-titlebar">
      <div className="desktop-titlebar-drag">
        <span className="desktop-titlebar-label">Malik Ecosystem</span>
      </div>

      <div className="desktop-win-controls" aria-label="Pencere kontrolleri">
        <Tooltip content="Küçült" placement="bottom" delayMs={320}>
          <button
            type="button"
            className="desktop-win-btn"
            onClick={() => void winApi?.minimize()}
            aria-label="Küçült"
          >
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.35" width="11" height="11" aria-hidden="true">
              <path d="M2 6h8" strokeLinecap="round" />
            </svg>
          </button>
        </Tooltip>

        <Tooltip content={maximized ? "Önceki boyut" : "Ekranı kapla"} placement="bottom" delayMs={320}>
          <button
            type="button"
            className="desktop-win-btn"
            onClick={() => void winApi?.toggleMaximize().then(setMaximized)}
            aria-label={maximized ? "Önceki boyut" : "Ekranı kapla"}
          >
            {maximized ? (
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.25" width="11" height="11" aria-hidden="true">
                <rect x="2" y="3.8" width="6.2" height="6.2" rx="1" />
                <path d="M3.8 3.8V2.6a.8.8 0 01.8-.8h4.8a.8.8 0 01.8.8v4.8a.8.8 0 01-.8.8H8.2" />
              </svg>
            ) : (
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.25" width="11" height="11" aria-hidden="true">
                <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" />
              </svg>
            )}
          </button>
        </Tooltip>

        <Tooltip content="Kapat" placement="bottom" delayMs={320}>
          <button
            type="button"
            className="desktop-win-btn is-close"
            onClick={() => void winApi?.close()}
            aria-label="Kapat"
          >
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" width="11" height="11" aria-hidden="true">
              <path d="M2.6 2.6l6.8 6.8M9.4 2.6l-6.8 6.8" strokeLinecap="round" />
            </svg>
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
