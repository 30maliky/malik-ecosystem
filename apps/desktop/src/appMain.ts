import path from "node:path";
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, session, shell, Tray } from "electron";
import { themes } from "@malik/shared";
import { autoUpdater } from "electron-updater";
import { registerClipboardIpc, reloadQuickWindow, stopClipboardWatcher } from "./clipboard";
import { closeDatabase, getPreference, initDatabase, registerDatabaseIpc, setPreference } from "./database";
import {
  clearDesktopBootPending,
  downloadAndStageDesktopOta,
  fetchDesktopOtaManifest,
  hasDesktopRuntimeBundle,
  isNewerOtaVersion,
  resolveActiveWebDistDir,
  rollbackDesktopOta,
  type DesktopOtaManifest
} from "./desktopOta";
import { registerDialogIpc } from "./dialogs";
import { registerDownloaderIpc, stopAllDownloads } from "./downloader";
import { registerEngineIpc, stopAllEngineProcesses } from "./engineRunner";
import { registerLocalDropIpc, stopLocalDropServer } from "./localDrop";
import { registerMacroIpc, stopMacroEngine } from "./macro";
import { handleOAuthCallbackRequest, startExternalGoogleOAuth } from "./main/oauthLoopback";
import {
  getLocalUiPort,
  setLocalStaticRoot,
  startLocalStaticServer,
  stopLocalStaticServer
} from "./main/staticServer";
import { registerSystemAndWindowIpc } from "./main/systemIpc";
import { setupWindowZoom } from "./main/zoomController";
import { registerTtsIpc } from "./tts";
import { loadWindowState, trackWindowState } from "./windowState";

export interface DesktopUpdateStatus {
  state: "idle" | "checking" | "available" | "downloading" | "downloaded" | "not-available" | "error";
  version?: string;
  percent?: number;
  message?: string;
}

export interface DesktopBootstrapContext {
  builtinDesktopDistDir: string;
  builtinWebDistDir: string;
  brandIconPath: string;
  otaRootDir: string;
  runtimeSource: "ota" | "builtin";
  runtimeVersion: string | null;
}

const DEV_SERVER_URL = process.env.DESKTOP_URL || "";

let bootCtx: DesktopBootstrapContext = {
  builtinDesktopDistDir: __dirname,
  builtinWebDistDir: path.join(__dirname, "..", "web-dist"),
  brandIconPath: app.isPackaged
    ? path.join(__dirname, "..", "brand", "logo-circle.png")
    : path.resolve(__dirname, "..", "..", "..", "assets", "brand", "logo-circle.png"),
  otaRootDir: path.join(app.getPath("userData"), "ota"),
  runtimeSource: "builtin",
  runtimeVersion: null
};

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let updaterWired = false;
let ecosystemIpcWired = false;
let activeOtaVersion: string | null = null;
let activeUiSource: "ota" | "builtin" = "builtin";
let otaRollbackAttempted = false;

function getDesktopOtaRootDir(): string {
  return bootCtx.otaRootDir;
}

function getBuiltinWebDistDir(): string {
  return bootCtx.builtinWebDistDir;
}

function getBrandIconPath(): string {
  return bootCtx.brandIconPath;
}

function getCloseToTrayEnabled(): boolean {
  // Varsayılan: açık. Kullanıcı Ayarlar'dan açıkça kapatmadıkça X, uygulamayı tepsiye gizler.
  return getPreference<boolean>("close-to-tray") !== false;
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function ensureLocalUiServer(distDir: string): Promise<string> {
  return startLocalStaticServer(distDir, (req, res) => {
    handleOAuthCallbackRequest(req, res, showMainWindow);
  });
}

function destroyTray(): void {
  if (tray) {
    try {
      tray.destroy();
    } catch {
      // ignore
    }
    tray = null;
  }
}

function ensureTray(): void {
  if (tray) return;
  const iconPath = getBrandIconPath();
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  if (icon.isEmpty()) return;
  tray = new Tray(icon);
  tray.setToolTip(getCloseToTrayEnabled() ? "Malik Ecosystem — Arka planda çalışıyor" : "Malik Ecosystem");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "Malik Ecosystem'i Aç",
        click: () => showMainWindow()
      },
      {
        label: "Fare Makrosunu Durdur",
        click: () => {
          stopMacroEngine();
        }
      },
      { type: "separator" },
      {
        label: "Tamamen Çıkış Yap",
        click: () => {
          isQuitting = true;
          app.quit();
        }
      }
    ])
  );
  tray.on("click", () => showMainWindow());
  tray.on("double-click", () => showMainWindow());
}

function broadcastUpdateStatus(status: DesktopUpdateStatus) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("updater:status", status);
}

function setupAutoUpdater() {
  if (updaterWired) return;
  updaterWired = true;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    broadcastUpdateStatus({ state: "checking" });
  });

  autoUpdater.on("update-available", (info) => {
    broadcastUpdateStatus({ state: "available", version: info.version });
  });

  autoUpdater.on("download-progress", (progress) => {
    broadcastUpdateStatus({
      state: "downloading",
      percent: Math.round(progress.percent)
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    broadcastUpdateStatus({ state: "downloaded", version: info.version });
  });

  autoUpdater.on("update-not-available", () => {
    broadcastUpdateStatus({ state: "not-available", version: app.getVersion() });
  });

  autoUpdater.on("error", (err) => {
    broadcastUpdateStatus({
      state: "error",
      message: err instanceof Error ? err.message : "Güncelleme kontrol edilemedi."
    });
  });

  ipcMain.handle("updater:check", async () => {
    if (!app.isPackaged) {
      broadcastUpdateStatus({ state: "not-available", version: app.getVersion() });
      return { ok: true, packaged: false };
    }
    try {
      await autoUpdater.checkForUpdates();
      return { ok: true, packaged: true };
    } catch {
      return { ok: false, packaged: true };
    }
  });

  ipcMain.handle("updater:install", () => {
    if (app.isPackaged) {
      autoUpdater.quitAndInstall();
    }
  });

  ipcMain.handle("updater:getOtaState", () => {
    return {
      packaged: app.isPackaged,
      appVersion: app.getVersion(),
      otaVersion: activeOtaVersion
    };
  });

  ipcMain.handle("updater:applyOta", async (_event, manifest: DesktopOtaManifest) => {
    if (!app.isPackaged) {
      return {
        ok: false,
        error: "Geliştirici modunda OTA paketi uygulanmaz; uygulama doğrudan yerel kaynak koddan çalışır."
      };
    }

    const res = await downloadAndStageDesktopOta(getDesktopOtaRootDir(), manifest, (percent) => {
      broadcastUpdateStatus({
        state: "downloading",
        version: manifest?.version,
        percent
      });
    });

    if (!res.ok || !res.dir) {
      broadcastUpdateStatus({
        state: "error",
        version: manifest?.version,
        message: res.error || "OTA güncellemesi uygulanamadı."
      });
      return res;
    }

    activeOtaVersion = res.version ?? manifest.version;
    activeUiSource = "ota";
    otaRollbackAttempted = false;
    setLocalStaticRoot(res.dir);
    broadcastUpdateStatus({
      state: "downloaded",
      version: activeOtaVersion
    });

    const targetDir = res.dir;
    const includesDesktopRuntime = hasDesktopRuntimeBundle(targetDir);

    if (includesDesktopRuntime) {
      // Full-stack OTA (Electron main process + preload + web UI): relaunch cleanly into new desktop-dist
      setTimeout(() => {
        isQuitting = true;
        app.relaunch();
        app.exit(0);
      }, 450);
    } else {
      // Web-only OTA: hot-reload windows in place with zero restart
      setTimeout(() => {
        void ensureLocalUiServer(targetDir).then((url) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            void mainWindow.loadURL(url);
          }
          reloadQuickWindow(url);
        });
      }, 500);
    }

    return res;
  });
}

function setupEcosystemIpc() {
  if (ecosystemIpcWired) return;
  ecosystemIpcWired = true;

  const getWindow = () => mainWindow;
  registerDatabaseIpc(getWindow);
  registerDialogIpc();
  registerEngineIpc();
  registerTtsIpc();
  registerMacroIpc(getWindow);
  registerClipboardIpc({
    getMainWindow: getWindow,
    getRendererUrl: () => {
      if (!app.isPackaged && DEV_SERVER_URL) return DEV_SERVER_URL;
      const port = getLocalUiPort();
      return port > 0 ? `http://127.0.0.1:${port}` : null;
    },
    preloadPath: path.join(__dirname, "preload.js")
  });
  registerDownloaderIpc(getWindow);
  registerLocalDropIpc(getWindow);
  registerSystemAndWindowIpc({
    getWindow,
    getCloseToTrayEnabled,
    ensureTray,
    distDir: bootCtx.builtinDesktopDistDir
  });

  ipcMain.handle("auth:googleExternal", async () => {
    const distDir = app.isPackaged
      ? getBuiltinWebDistDir()
      : path.resolve(bootCtx.builtinDesktopDistDir, "..", "..", "ecosystem", "dist");
    await ensureLocalUiServer(distDir);
    return startExternalGoogleOAuth({
      distDir: bootCtx.builtinDesktopDistDir,
      localUiPort: getLocalUiPort()
    });
  });
}

function createMainWindow(): BrowserWindow {
  const iconPath = getBrandIconPath();
  const savedBounds = loadWindowState();
  const savedTheme = getPreference<string>("theme") === "light" ? "light" : "dark";
  const savedSidebarOpen = getPreference<boolean>("sidebar-open") !== false;
  nativeTheme.themeSource = savedTheme;

  const window = new BrowserWindow({
    width: savedBounds.width,
    height: savedBounds.height,
    x: savedBounds.x,
    y: savedBounds.y,
    minWidth: 760,
    minHeight: 540,
    title: "Malik Ecosystem",
    icon: iconPath,
    backgroundColor: themes[savedTheme].canvas,
    titleBarStyle: "hidden",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      additionalArguments: [
        `--malik-theme=${savedTheme}`,
        `--malik-sidebar-open=${savedSidebarOpen ? "true" : "false"}`
      ],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow = window;
  trackWindowState(window);
  setupWindowZoom(window);

  window.once("ready-to-show", () => {
    if (savedBounds.isMaximized) {
      window.maximize();
    }
    window.show();
    window.focus();
  });

  window.on("maximize", () => {
    if (!window.isDestroyed()) window.webContents.send("window:maximized", true);
  });

  window.on("unmaximize", () => {
    if (!window.isDestroyed()) window.webContents.send("window:maximized", false);
  });

  window.on("close", (event) => {
    if (!isQuitting && getCloseToTrayEnabled()) {
      event.preventDefault();
      ensureTray();
      window.hide();
    }
  });

  window.on("closed", () => {
    if (mainWindow === window) mainWindow = null;
  });

  const triggerOtaRollback = (reason: string) => {
    if (!app.isPackaged || activeUiSource !== "ota" || otaRollbackAttempted) return false;
    console.error(`[desktop] Rolling back OTA bundle (${reason})`);
    otaRollbackAttempted = true;
    const rb = rollbackDesktopOta(getDesktopOtaRootDir(), getBuiltinWebDistDir());
    activeOtaVersion = rb.activeVersion;
    activeUiSource = rb.activeVersion ? "ota" : "builtin";
    setLocalStaticRoot(rb.activeDir);
    if (bootCtx.runtimeSource === "ota") {
      // Main process itself came from the failed OTA: relaunch cleanly into rolled-back runtime
      isQuitting = true;
      app.relaunch();
      app.exit(0);
      return true;
    }
    void ensureLocalUiServer(rb.activeDir).then((url) => {
      if (!window.isDestroyed()) {
        void window.loadURL(url);
      }
      reloadQuickWindow(url);
    });
    return true;
  };

  window.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    console.error(`[desktop] Failed to load UI (${errorCode}): ${errorDescription}`);
    if (triggerOtaRollback(`did-fail-load ${errorCode}: ${errorDescription}`)) {
      return;
    }
    window.show();
  });

  let bootHeartbeatTimer: NodeJS.Timeout | null = null;
  window.webContents.on("did-finish-load", () => {
    if (bootHeartbeatTimer) {
      clearTimeout(bootHeartbeatTimer);
      bootHeartbeatTimer = null;
    }
    if (!app.isPackaged || activeUiSource !== "ota" || otaRollbackAttempted) return;
    bootHeartbeatTimer = setTimeout(() => {
      bootHeartbeatTimer = null;
      if (window.isDestroyed() || activeUiSource !== "ota" || otaRollbackAttempted) return;
      void window.webContents
        .executeJavaScript("Boolean(window.__MALIK_APP_BOOTED__)", true)
        .then((booted) => {
          if (booted) {
            clearDesktopBootPending(getDesktopOtaRootDir());
          } else {
            triggerOtaRollback("boot-heartbeat-timeout");
          }
        })
        .catch(() => {
          triggerOtaRollback("boot-heartbeat-eval-error");
        });
    }, 8_000);
  });

  window.on("closed", () => {
    if (bootHeartbeatTimer) {
      clearTimeout(bootHeartbeatTimer);
      bootHeartbeatTimer = null;
    }
  });

  const isAllowedAppNavigation = (targetUrl: string): boolean => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
      if (DEV_SERVER_URL) {
        const devParsed = new URL(DEV_SERVER_URL);
        if (parsed.origin === devParsed.origin) return true;
      }
      const localUiPort = getLocalUiPort();
      if (localUiPort > 0) {
        const expectedPort = String(localUiPort);
        const actualPort = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
        if ((parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") && actualPort === expectedPort) {
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  };

  window.webContents.on("will-navigate", (event, url) => {
    if (isAllowedAppNavigation(url)) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
  });

  window.webContents.on("will-redirect", (event, url) => {
    if (isAllowedAppNavigation(url)) return;
    event.preventDefault();
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (url === "about:blank") {
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 520,
            height: 660,
            autoHideMenuBar: true,
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true
            }
          }
        };
      }
      const parsed = new URL(url);
      const isAuthPopup =
        parsed.hostname === "accounts.google.com" ||
        parsed.hostname.endsWith(".firebaseapp.com") ||
        parsed.hostname.endsWith(".web.app") ||
        parsed.hostname === "localhost";
      if (isAuthPopup) {
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 520,
            height: 660,
            autoHideMenuBar: true,
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true
            }
          }
        };
      }
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: "deny" };
  });

  if (app.isPackaged) {
    const resolved = resolveActiveWebDistDir(
      getDesktopOtaRootDir(),
      getBuiltinWebDistDir(),
      app.getVersion()
    );
    activeOtaVersion = resolved.version;
    activeUiSource = resolved.source;
    otaRollbackAttempted = false;
    setLocalStaticRoot(resolved.dir);
    void ensureLocalUiServer(resolved.dir).then((url) => window.loadURL(url));
    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch(() => undefined);
    }, 3000);
  } else if (DEV_SERVER_URL) {
    void window.loadURL(DEV_SERVER_URL);
  } else {
    const distDir = path.resolve(bootCtx.builtinDesktopDistDir, "..", "..", "ecosystem", "dist");
    void ensureLocalUiServer(distDir).then((url) => window.loadURL(url));
  }

  return window;
}

export function startDesktopApp(ctx?: Partial<DesktopBootstrapContext>): void {
  if (ctx) {
    bootCtx = { ...bootCtx, ...ctx };
  }

  const gotSingleInstanceLock = app.requestSingleInstanceLock();

  if (!gotSingleInstanceLock) {
    clearDesktopBootPending(getDesktopOtaRootDir());
    app.quit();
    return;
  }

  app.on("second-instance", () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createMainWindow();
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    const cleanChromeUa = session.defaultSession
      .getUserAgent()
      .replace(/\s*Electron\/[\d.]+/gi, "");
    session.defaultSession.webRequest.onBeforeSendHeaders(
      { urls: ["https://accounts.google.com/*", "https://*.firebaseapp.com/*"] },
      (details, callback) => {
        details.requestHeaders["User-Agent"] = cleanChromeUa;
        callback({ requestHeaders: details.requestHeaders });
      }
    );

    await initDatabase();

    if (getPreference<string>("theme") === null) {
      setPreference("theme", "dark");
    }
    if (getPreference<boolean>("close-to-tray") === null) {
      setPreference("close-to-tray", true);
    }
    if (app.isPackaged && getPreference<boolean>("open-at-login") === null) {
      setPreference("open-at-login", true);
      try {
        app.setLoginItemSettings({ openAtLogin: true });
      } catch {
        // ignore login item failure
      }
    }

    setupAutoUpdater();
    setupEcosystemIpc();
    ensureTray();
    createMainWindow();

    // Mark OTA desktop main-process runtime healthy once IPC + window are up
    if (bootCtx.runtimeSource === "ota") {
      setTimeout(() => {
        clearDesktopBootPending(getDesktopOtaRootDir());
      }, 4_000);
    }

    if (app.isPackaged) {
      void (async () => {
        try {
          const otaRoot = getDesktopOtaRootDir();
          const current = resolveActiveWebDistDir(otaRoot, getBuiltinWebDistDir(), app.getVersion());
          const manifest = await fetchDesktopOtaManifest(undefined, 5_000);
          if (manifest && isNewerOtaVersion(manifest.version, current.version || app.getVersion())) {
            await downloadAndStageDesktopOta(otaRoot, manifest);
          }
        } catch {
          // Offline or unreachable — will retry on next launch or manual check
        }
      })();
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  }).catch((err) => {
    console.error("[desktop] Fatal startup error:", err);
  });

  app.on("before-quit", () => {
    isQuitting = true;
    destroyTray();
    stopLocalStaticServer();
    stopAllDownloads();
    stopAllEngineProcesses();
    stopMacroEngine();
    stopClipboardWatcher();
    void stopLocalDropServer();
    closeDatabase();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && !getCloseToTrayEnabled()) {
      app.quit();
    }
  });
}
