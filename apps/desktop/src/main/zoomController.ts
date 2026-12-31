import { type BrowserWindow, session } from "electron";
import { getPreference, setPreference } from "../database";

const ZOOM_MIN = -3;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.5;

/**
 * Browser-like zoom for the frameless window: Ctrl + mouse wheel, Ctrl + / Ctrl - / Ctrl 0.
 * Guards against ghost zoom-changed events when switching apps (Alt+Tab / unfocused wheel)
 * and restores the persisted zoom level cleanly on load/show/focus.
 */
export function setupWindowZoom(window: BrowserWindow): void {
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let lastFocusedAt = Date.now();

  const clamp = (level: number) =>
    Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(level / ZOOM_STEP) * ZOOM_STEP));

  const savedInit = getPreference<number>("zoom-level");
  let currentZoom = typeof savedInit === "number" ? clamp(savedInit) : 0;

  const applyZoom = (level: number, persist: boolean) => {
    if (window.isDestroyed()) return;
    const next = clamp(level);
    currentZoom = next;
    window.webContents.setZoomLevel(next);
    if (!persist) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => setPreference("zoom-level", next), 400);
  };

  const changeZoom = (delta: number) => {
    applyZoom(currentZoom + delta, true);
  };

  const canAcceptZoomInput = () =>
    !window.isDestroyed() &&
    window.isVisible() &&
    window.isFocused() &&
    Date.now() - lastFocusedAt >= 250;

  window.on("focus", () => {
    lastFocusedAt = Date.now();
    if (!window.isDestroyed() && Math.abs(window.webContents.getZoomLevel() - currentZoom) > 0.01) {
      window.webContents.setZoomLevel(currentZoom);
    }
  });

  window.on("show", () => {
    lastFocusedAt = Date.now();
    if (!window.isDestroyed()) {
      window.webContents.setZoomLevel(currentZoom);
    }
  });

  window.webContents.on("did-finish-load", () => {
    void window.webContents.setVisualZoomLevelLimits(1, 1);
    applyZoom(currentZoom, false);
  });

  window.webContents.on("zoom-changed", (_event, direction) => {
    if (!canAcceptZoomInput()) {
      if (!window.isDestroyed()) window.webContents.setZoomLevel(currentZoom);
      return;
    }
    changeZoom(direction === "in" ? ZOOM_STEP : -ZOOM_STEP);
  });

  window.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.alt) return;
    if (input.key === "F5" || ((input.control || input.meta) && input.key.toLowerCase() === "r")) {
      event.preventDefault();
      void session.defaultSession
        .clearCache()
        .catch(() => undefined)
        .finally(() => {
          if (!window.isDestroyed()) {
            window.webContents.reloadIgnoringCache();
          }
        });
      return;
    }
    if (!input.control && !input.meta) return;
    if (!canAcceptZoomInput()) return;

    if (input.key === "+" || input.key === "=") {
      event.preventDefault();
      changeZoom(ZOOM_STEP);
    } else if (input.key === "-" || input.key === "_") {
      event.preventDefault();
      changeZoom(-ZOOM_STEP);
    } else if (input.key === "0") {
      event.preventDefault();
      applyZoom(0, true);
    }
  });
}
