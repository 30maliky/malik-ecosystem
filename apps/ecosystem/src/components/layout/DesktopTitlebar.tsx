import { useEffect, useState } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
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
            <Minus size={12} strokeWidth={1.75} aria-hidden="true" />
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
              <Copy size={11} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Square size={10} strokeWidth={1.75} aria-hidden="true" />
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
            <X size={13} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
