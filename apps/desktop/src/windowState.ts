import fs from "node:fs";
import path from "node:path";
import { app, screen, type BrowserWindow } from "electron";

export interface WindowBoundsState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

const DEFAULT_STATE: WindowBoundsState = {
  width: 1220,
  height: 800,
  isMaximized: false
};

function getStateFilePath(): string {
  return path.join(app.getPath("userData"), "window-state.json");
}

function isWithinAnyDisplay(state: WindowBoundsState): boolean {
  if (typeof state.x !== "number" || typeof state.y !== "number") return false;
  const displays = screen.getAllDisplays();
  return displays.some(({ workArea }) => {
    const right = state.x! + state.width;
    const bottom = state.y! + state.height;
    return (
      state.x! >= workArea.x - 100 &&
      state.y! >= workArea.y - 50 &&
      right <= workArea.x + workArea.width + 100 &&
      bottom <= workArea.y + workArea.height + 100
    );
  });
}

export function loadWindowState(): WindowBoundsState {
  try {
    const raw = fs.readFileSync(getStateFilePath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<WindowBoundsState>;
    const candidate: WindowBoundsState = {
      width: typeof parsed.width === "number" && parsed.width >= 760 ? parsed.width : DEFAULT_STATE.width,
      height: typeof parsed.height === "number" && parsed.height >= 540 ? parsed.height : DEFAULT_STATE.height,
      x: typeof parsed.x === "number" ? parsed.x : undefined,
      y: typeof parsed.y === "number" ? parsed.y : undefined,
      isMaximized: Boolean(parsed.isMaximized)
    };
    if (!isWithinAnyDisplay(candidate)) {
      return { width: candidate.width, height: candidate.height, isMaximized: candidate.isMaximized };
    }
    return candidate;
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function trackWindowState(window: BrowserWindow): void {
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  const persist = () => {
    if (window.isDestroyed()) return;
    const isMaximized = window.isMaximized();
    const bounds = isMaximized ? window.getNormalBounds() : window.getBounds();
    const next: WindowBoundsState = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized
    };
    try {
      fs.mkdirSync(path.dirname(getStateFilePath()), { recursive: true });
      fs.writeFileSync(getStateFilePath(), JSON.stringify(next, null, 2), "utf8");
    } catch {
      // Ignore transient disk write failures
    }
  };

  const schedulePersist = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 250);
  };

  window.on("resize", schedulePersist);
  window.on("move", schedulePersist);
  window.on("close", () => {
    if (saveTimer) clearTimeout(saveTimer);
    persist();
  });
}
