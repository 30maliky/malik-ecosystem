import {
  BrowserWindow,
  clipboard,
  globalShortcut,
  ipcMain,
  screen
} from "electron";
import { getPreference, setPreference } from "./database";

export type QuickToolId = "memory" | "downloader" | "drop" | "macro";

export interface ClipboardCaptureEntry {
  text: string;
  ts: number;
}

export interface ClipboardIpcDeps {
  getMainWindow: () => BrowserWindow | null;
  getRendererUrl: () => string | null;
  preloadPath: string;
}

const POLL_INTERVAL_MS = 650;
const MAX_TEXT_LENGTH = 20_000;
const MAX_BUFFER_ITEMS = 25;
const BLUR_GUARD_MS = 280;

const QUICK_TOOL_SHORTCUTS: Array<{
  toolId: QuickToolId;
  accelerator: string;
  label: string;
  width: number;
  height: number;
}> = [
  { toolId: "macro", accelerator: "CommandOrControl+Alt+Z", label: "Ctrl+Alt+Z", width: 760, height: 640 },
  { toolId: "downloader", accelerator: "CommandOrControl+Alt+X", label: "Ctrl+Alt+X", width: 760, height: 640 },
  { toolId: "drop", accelerator: "CommandOrControl+Alt+C", label: "Ctrl+Alt+C", width: 760, height: 640 },
  { toolId: "memory", accelerator: "CommandOrControl+Alt+V", label: "Ctrl+Alt+V", width: 780, height: 564 }
];

let pollTimer: NodeJS.Timeout | null = null;
let warmTimer: NodeJS.Timeout | null = null;
let hideFallbackTimer: NodeJS.Timeout | null = null;
let watching = true;
let lastSeenText = "";
let registeredShortcuts: Partial<Record<QuickToolId, string>> = {};
let recentBuffer: ClipboardCaptureEntry[] = [];
let depsRef: ClipboardIpcDeps | null = null;
let quickWindow: BrowserWindow | null = null;
let quickWindowReady = false;
let quickWindowQuitting = false;
let activeQuickTool: QuickToolId | null = null;
let quickWindowVisibleState = false;
let lastShownAt = 0;

function pushBuffer(entry: ClipboardCaptureEntry): void {
  recentBuffer = [
    entry,
    ...recentBuffer.filter((item) => item.text !== entry.text)
  ].slice(0, MAX_BUFFER_ITEMS);
}

function sendToAllWindows(channel: string, payload: unknown, excludeWebContentsId?: number): void {
  const targets = [depsRef?.getMainWindow(), quickWindow];
  for (const win of targets) {
    if (!win || win.isDestroyed()) continue;
    if (excludeWebContentsId !== undefined && win.webContents.id === excludeWebContentsId) continue;
    win.webContents.send(channel, payload);
  }
}

async function pollClipboard(): Promise<void> {
  if (!watching) return;
  let current = "";
  try {
    current = await clipboard.readText();
  } catch {
    return;
  }
  const trimmed = current.trim();
  if (!trimmed || current.length > MAX_TEXT_LENGTH) return;
  if (current === lastSeenText) return;

  lastSeenText = current;
  const entry: ClipboardCaptureEntry = { text: current, ts: Date.now() };
  pushBuffer(entry);
  sendToAllWindows("clipboard:changed", entry);
}

function startPolling(): void {
  if (pollTimer) return;
  void Promise.resolve(clipboard.readText())
    .then((text) => {
      lastSeenText = text;
    })
    .catch(() => {
      lastSeenText = "";
    });
  pollTimer = setInterval(() => {
    void pollClipboard();
  }, POLL_INTERVAL_MS);
}

function stopPolling(): void {
  if (!pollTimer) return;
  clearInterval(pollTimer);
  pollTimer = null;
}

function positionQuickWindowOnActiveDisplay(win: BrowserWindow, toolId: QuickToolId): void {
  const spec = QUICK_TOOL_SHORTCUTS.find((s) => s.toolId === toolId) ?? QUICK_TOOL_SHORTCUTS[0]!;
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const { x, y, width, height } = display.workArea;
  const targetWidth = Math.min(spec.width, Math.max(360, width - 24));
  const targetHeight = Math.min(spec.height, Math.max(380, height - 32));
  const targetX = Math.round(x + (width - targetWidth) / 2);
  const targetY = Math.round(y + (height - targetHeight) / 2);
  win.setBounds({ x: targetX, y: targetY, width: targetWidth, height: targetHeight }, false);
}

function requestAnimatedHide(): void {
  if (!quickWindow || quickWindow.isDestroyed() || !quickWindow.isVisible()) {
    quickWindowVisibleState = false;
    activeQuickTool = null;
    return;
  }
  if (!quickWindowVisibleState) return;
  quickWindowVisibleState = false;
  quickWindow.webContents.send("clipboard:quick-hide");
  if (hideFallbackTimer) clearTimeout(hideFallbackTimer);
  // Safety fallback in case renderer didn't call hideQuickWindow after exit animation
  hideFallbackTimer = setTimeout(() => {
    hideFallbackTimer = null;
    if (!quickWindowVisibleState && quickWindow && !quickWindow.isDestroyed() && quickWindow.isVisible()) {
      quickWindow.hide();
      activeQuickTool = null;
    }
  }, 260);
}

function ensureQuickWindow(): BrowserWindow | null {
  if (quickWindow && !quickWindow.isDestroyed()) return quickWindow;
  if (!depsRef) return null;
  const baseUrl = depsRef.getRendererUrl();
  if (!baseUrl) return null;

  const savedTheme = getPreference<string>("theme") === "light" ? "light" : "dark";
  quickWindowReady = false;

  const win = new BrowserWindow({
    width: 780,
    height: 564,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    hasShadow: false,
    webPreferences: {
      preload: depsRef.preloadPath,
      additionalArguments: [`--malik-theme=${savedTheme}`, "--malik-quick-memory=true"],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  try {
    win.setAlwaysOnTop(true, "pop-up-menu");
  } catch {
    win.setAlwaysOnTop(true);
  }

  win.webContents.once("did-finish-load", () => {
    quickWindowReady = true;
  });

  win.on("blur", () => {
    // Ignore transient Windows focus-transfer blur right after show()
    if (Date.now() - lastShownAt < BLUR_GUARD_MS) return;
    requestAnimatedHide();
  });

  win.on("close", (event) => {
    if (!quickWindowQuitting) {
      event.preventDefault();
      requestAnimatedHide();
    }
  });

  win.on("closed", () => {
    if (quickWindow === win) {
      quickWindow = null;
      quickWindowReady = false;
      quickWindowVisibleState = false;
      activeQuickTool = null;
    }
  });

  const separator = baseUrl.includes("?") ? "&" : "?";
  void win.loadURL(`${baseUrl}${separator}quick-memory=1`);
  quickWindow = win;
  return win;
}

function triggerQuickTool(toolId: QuickToolId): void {
  // If user is already focused inside the main Malik window, open/toggle the real
  // in-app blurred modal instead of floating a second OS window over Malik.
  const mainWin = depsRef?.getMainWindow() ?? null;
  if (mainWin && !mainWin.isDestroyed() && mainWin.isVisible() && mainWin.isFocused()) {
    if (quickWindow && !quickWindow.isDestroyed() && quickWindow.isVisible()) {
      requestAnimatedHide();
    }
    mainWin.webContents.send("clipboard:quick-open", { toolId, fromBackground: false });
    return;
  }

  // Prevent rapid double-triggers within 160ms
  if (Date.now() - lastShownAt < 160 && activeQuickTool === toolId && quickWindowVisibleState) {
    return;
  }

  const win = ensureQuickWindow();
  if (!win || win.isDestroyed()) return;

  // Pressing the same hotkey while visible smoothly closes the window
  if (win.isVisible() && quickWindowVisibleState && activeQuickTool === toolId) {
    requestAnimatedHide();
    return;
  }

  if (hideFallbackTimer) {
    clearTimeout(hideFallbackTimer);
    hideFallbackTimer = null;
  }

  const reveal = () => {
    if (win.isDestroyed()) return;
    activeQuickTool = toolId;
    quickWindowVisibleState = true;
    lastShownAt = Date.now();
    positionQuickWindowOnActiveDisplay(win, toolId);
    win.webContents.send("clipboard:quick-show", { toolId });
    // Let React mount the entering frame before showing the native window (zero stale frame flash)
    setTimeout(() => {
      if (win.isDestroyed() || !quickWindowVisibleState) return;
      if (!win.isVisible()) win.show();
      win.focus();
    }, 18);
  };

  if (quickWindowReady) {
    reveal();
  } else {
    win.webContents.once("did-finish-load", () => {
      quickWindowReady = true;
      reveal();
    });
  }
}

function registerQuickToolShortcuts(): void {
  registeredShortcuts = {};
  for (const item of QUICK_TOOL_SHORTCUTS) {
    try {
      if (globalShortcut.isRegistered(item.accelerator)) {
        globalShortcut.unregister(item.accelerator);
      }
      const ok = globalShortcut.register(item.accelerator, () => {
        triggerQuickTool(item.toolId);
      });
      if (ok) {
        registeredShortcuts[item.toolId] = item.label;
      }
    } catch {
      // skip conflicting OS shortcut silently
    }
  }
}

export function broadcastThemeToQuickWindow(theme: "light" | "dark"): void {
  if (quickWindow && !quickWindow.isDestroyed()) {
    quickWindow.webContents.send("window:theme-changed", theme);
  }
}

export function reloadQuickWindow(baseUrl: string): void {
  if (!quickWindow || quickWindow.isDestroyed()) return;
  quickWindowReady = false;
  quickWindowVisibleState = false;
  activeQuickTool = null;
  if (quickWindow.isVisible()) quickWindow.hide();
  const separator = baseUrl.includes("?") ? "&" : "?";
  void quickWindow.loadURL(`${baseUrl}${separator}quick-memory=1`);
}

export function registerClipboardIpc(deps: ClipboardIpcDeps): void {
  depsRef = deps;
  quickWindowQuitting = false;

  const savedWatch = getPreference<boolean>("clipboard-watch");
  watching = savedWatch !== false;
  if (watching) startPolling();
  registerQuickToolShortcuts();

  // Pre-warm the single shared transparent mini-window so any Ctrl+Alt+M/D/L/V opens in <20ms
  warmTimer = setTimeout(() => {
    ensureQuickWindow();
  }, 1600);

  ipcMain.handle("clipboard:getState", () => ({
    watching,
    shortcut: registeredShortcuts.memory ?? null,
    shortcuts: { ...registeredShortcuts },
    recentBuffer: [...recentBuffer]
  }));

  ipcMain.handle("clipboard:setWatching", (_event, enabled: boolean) => {
    watching = Boolean(enabled);
    setPreference("clipboard-watch", watching);
    if (watching) startPolling();
    else stopPolling();
    sendToAllWindows("clipboard:watch-changed", watching);
    return { watching };
  });

  ipcMain.handle("clipboard:readText", async () => {
    try {
      return await clipboard.readText();
    } catch {
      return "";
    }
  });

  ipcMain.handle("clipboard:writeText", (_event, text: string) => {
    if (typeof text !== "string") return false;
    try {
      lastSeenText = text;
      clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle("clipboard:notifyVaultUpdated", (event) => {
    sendToAllWindows("clipboard:vault-updated", { ts: Date.now() }, event.sender.id);
    return true;
  });

  ipcMain.handle("clipboard:hideQuickWindow", () => {
    if (hideFallbackTimer) {
      clearTimeout(hideFallbackTimer);
      hideFallbackTimer = null;
    }
    quickWindowVisibleState = false;
    activeQuickTool = null;
    if (quickWindow && !quickWindow.isDestroyed() && quickWindow.isVisible()) {
      quickWindow.hide();
      return true;
    }
    return false;
  });

  ipcMain.handle("clipboard:returnFocus", () => {
    requestAnimatedHide();
    return true;
  });
}

export function stopClipboardWatcher(): void {
  quickWindowQuitting = true;
  if (warmTimer) {
    clearTimeout(warmTimer);
    warmTimer = null;
  }
  if (hideFallbackTimer) {
    clearTimeout(hideFallbackTimer);
    hideFallbackTimer = null;
  }
  stopPolling();
  for (const item of QUICK_TOOL_SHORTCUTS) {
    try {
      if (globalShortcut.isRegistered(item.accelerator)) {
        globalShortcut.unregister(item.accelerator);
      }
    } catch {
      // ignore shutdown cleanup errors
    }
  }
  registeredShortcuts = {};
  if (quickWindow && !quickWindow.isDestroyed()) {
    quickWindow.destroy();
    quickWindow = null;
  }
}
