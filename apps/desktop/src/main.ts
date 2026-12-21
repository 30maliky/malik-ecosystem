import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { app, BrowserWindow, ipcMain, Menu, nativeImage, session, shell, Tray } from "electron";
import { autoUpdater } from "electron-updater";
import { closeDatabase, getPreference, initDatabase, registerDatabaseIpc, setPreference } from "./database";
import {
  downloadAndStageDesktopOta,
  resolveActiveWebDistDir,
  rollbackDesktopOta,
  type DesktopOtaManifest
} from "./desktopOta";
import { registerDialogIpc } from "./dialogs";
import { registerDownloaderIpc, stopAllDownloads } from "./downloader";
import { registerEngineIpc } from "./engineRunner";
import { registerLocalDropIpc, stopLocalDropServer } from "./localDrop";
import { registerMacroIpc, stopMacroEngine } from "./macro";
import { registerTtsIpc } from "./tts";
import { loadWindowState, trackWindowState } from "./windowState";

const DEV_SERVER_URL = process.env.DESKTOP_URL || "";
const LOCAL_UI_PORT = 41731;
let localUiServer: http.Server | null = null;
let localUiPort: number = LOCAL_UI_PORT;
let localUiUrlPromise: Promise<string> | null = null;
let localStaticRoot = "";
let activeOtaVersion: string | null = null;
let activeUiSource: "ota" | "builtin" = "builtin";
let otaRollbackAttempted = false;
let pendingDesktopAuth: {
  state: string;
  resolve: (res: { ok: boolean; idToken?: string; accessToken?: string; error?: string }) => void;
  timer: NodeJS.Timeout;
} | null = null;

const STATIC_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf"
};

function getDesktopOtaRootDir(): string {
  return path.join(app.getPath("userData"), "ota");
}

function getBuiltinWebDistDir(): string {
  return path.join(__dirname, "..", "web-dist");
}

function setLocalStaticRoot(nextDir: string): void {
  localStaticRoot = path.resolve(nextDir);
}

function startLocalStaticServer(distDir: string): Promise<string> {
  if (!localStaticRoot) {
    setLocalStaticRoot(distDir);
  }
  if (localUiUrlPromise) return localUiUrlPromise;

  localUiUrlPromise = new Promise<string>((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = (req.url ?? "/").split("?")[0] ?? "/";

      if (reqUrl.startsWith("/__gym_media/")) {
        const mediaMatch = reqUrl.match(/^\/__gym_media\/(clip|still)\/([a-zA-Z0-9_-]+)\.(mp4|webp)$/);
        if (!mediaMatch) {
          res.statusCode = 400;
          res.end("Bad Media Request");
          return;
        }
        const [, folder, id, extName] = mediaMatch;
        const candidateRoots = [
          path.join(app.getPath("documents"), "MalikEcosystem", "gym-media"),
          path.join(app.getPath("desktop"), "openGym-main", "catalogue", "media")
        ];
        let mediaFile: string | null = null;
        for (const rootDir of candidateRoots) {
          const p = path.join(rootDir, folder!, `${id}.${extName}`);
          if (fs.existsSync(p) && !fs.statSync(p).isDirectory()) {
            mediaFile = p;
            break;
          }
        }
        if (!mediaFile) {
          res.statusCode = 404;
          res.end("Media Not Found");
          return;
        }
        const stat = fs.statSync(mediaFile);
        const mime = extName === "mp4" ? "video/mp4" : "image/webp";
        res.setHeader("Content-Type", mime);
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("Accept-Ranges", "bytes");
        const range = req.headers.range;
        if (range) {
          const m = range.match(/bytes=(\d*)-(\d*)/);
          const start = m && m[1] ? Number.parseInt(m[1], 10) : 0;
          const end = m && m[2] ? Math.min(Number.parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
          if (start >= stat.size || start > end) {
            res.statusCode = 416;
            res.setHeader("Content-Range", `bytes */${stat.size}`);
            res.end();
            return;
          }
          res.statusCode = 206;
          res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
          res.setHeader("Content-Length", String(end - start + 1));
          fs.createReadStream(mediaFile, { start, end }).pipe(res);
          return;
        }
        res.setHeader("Content-Length", String(stat.size));
        fs.createReadStream(mediaFile).pipe(res);
        return;
      }

      if (reqUrl === "/__desktop_auth_callback") {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("Method Not Allowed");
          return;
        }
        const hostHeader = String(req.headers.host || "");
        if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader)) {
          res.statusCode = 403;
          res.end("Forbidden host");
          return;
        }
        let body = "";
        let aborted = false;
        req.on("data", (chunk) => {
          if (aborted) return;
          body += String(chunk);
          if (body.length > 65536) {
            aborted = true;
            res.statusCode = 413;
            res.end("Payload too large");
            req.destroy();
          }
        });
        req.on("end", () => {
          if (aborted) return;
          try {
            const payload = JSON.parse(body) as {
              state?: string;
              idToken?: string;
              accessToken?: string;
              error?: string;
            };
            if (!pendingDesktopAuth || !payload.state || payload.state !== pendingDesktopAuth.state) {
              res.statusCode = 400;
              res.end("Invalid state");
              return;
            }
            const current = pendingDesktopAuth;
            pendingDesktopAuth = null;
            clearTimeout(current.timer);
            if (payload.idToken || payload.accessToken) {
              current.resolve({
                ok: true,
                idToken: payload.idToken,
                accessToken: payload.accessToken
              });
            } else {
              current.resolve({
                ok: false,
                error: payload.error || "Google kimlik belirteci alınamadı."
              });
            }
            if (mainWindow && !mainWindow.isDestroyed()) {
              if (mainWindow.isMinimized()) mainWindow.restore();
              mainWindow.show();
              mainWindow.focus();
            }
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: true }));
          } catch {
            res.statusCode = 400;
            res.end("Bad JSON");
          }
        });
        return;
      }

      let rawPath = "/";
      try {
        rawPath = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
      } catch {
        res.statusCode = 400;
        res.end("Bad Request");
        return;
      }

      if (rawPath.includes("\0")) {
        res.statusCode = 400;
        res.end("Bad Request");
        return;
      }

      const currentRoot = localStaticRoot;
      const rel = rawPath === "/" ? "index.html" : rawPath.replace(/^\/+/, "");
      const candidate = path.resolve(currentRoot, rel);
      const isInsideRoot =
        candidate === currentRoot || candidate.startsWith(currentRoot + path.sep);

      let target = isInsideRoot ? candidate : path.join(currentRoot, "index.html");
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        // Fallback for relative asset paths requested from nested SPA routes (e.g. /ui-kit/assets/index.js)
        const assetsMatch = rel.match(/(?:^|\/)(assets\/.+)$/);
        if (assetsMatch?.[1]) {
          const rootAsset = path.resolve(currentRoot, assetsMatch[1]);
          if (
            rootAsset.startsWith(currentRoot + path.sep) &&
            fs.existsSync(rootAsset) &&
            !fs.statSync(rootAsset).isDirectory()
          ) {
            target = rootAsset;
          }
        }
      }

      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        if (path.extname(rel)) {
          res.statusCode = 404;
          res.end("Not Found");
          return;
        }
        target = path.join(currentRoot, "index.html");
      }

      const ext = path.extname(target).toLowerCase();
      res.setHeader("Content-Type", STATIC_MIME[ext] ?? "application/octet-stream");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      if (ext === ".html") {
        // Ensure relative ./assets/ links always resolve from root even when reloading nested routes (/ui-kit/all)
        const html = fs.readFileSync(target, "utf8");
        const patched = html.includes("<base ")
          ? html
          : html.replace("<head>", '<head>\n    <base href="/" />');
        res.end(patched);
        return;
      }
      fs.createReadStream(target).pipe(res);
    });

    server.once("error", () => {
      // Fallback to an ephemeral localhost port if LOCAL_UI_PORT is busy
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : LOCAL_UI_PORT;
        localUiPort = port;
        localUiServer = server;
        resolve(`http://localhost:${port}`);
      });
    });

    server.listen(LOCAL_UI_PORT, "127.0.0.1", () => {
      localUiPort = LOCAL_UI_PORT;
      localUiServer = server;
      resolve(`http://localhost:${LOCAL_UI_PORT}`);
    });
  });

  return localUiUrlPromise;
}

export interface DesktopUpdateStatus {
  state: "idle" | "checking" | "available" | "downloading" | "downloaded" | "not-available" | "error";
  version?: string;
  percent?: number;
  message?: string;
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let updaterWired = false;
let ecosystemIpcWired = false;

function getBrandIconPath(): string {
  return app.isPackaged
    ? path.join(__dirname, "..", "brand", "logo-circle.png")
    : path.resolve(__dirname, "..", "..", "..", "assets", "brand", "logo-circle.png");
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
    setTimeout(() => {
      void startLocalStaticServer(targetDir).then((url) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          void mainWindow.loadURL(url);
        }
      });
    }, 500);

    return res;
  });
}

function setupEcosystemIpc() {
  if (ecosystemIpcWired) return;
  ecosystemIpcWired = true;

  const getWindow = () => mainWindow;
  registerDatabaseIpc();
  registerDialogIpc();
  registerEngineIpc();
  registerTtsIpc();
  registerMacroIpc(getWindow);
  registerDownloaderIpc(getWindow);
  registerLocalDropIpc(getWindow);

  ipcMain.handle("auth:googleExternal", async () => {
    const distDir = app.isPackaged
      ? path.join(__dirname, "..", "web-dist")
      : path.resolve(__dirname, "..", "..", "ecosystem", "dist");
    await startLocalStaticServer(distDir);

    if (pendingDesktopAuth) {
      clearTimeout(pendingDesktopAuth.timer);
      pendingDesktopAuth.resolve({ ok: false, error: "Yeni giriş isteği başlatıldı." });
      pendingDesktopAuth = null;
    }

    const nonce = crypto.randomBytes(24).toString("hex");
    const authUrl = `http://localhost:${localUiPort}/?desktop_auth_state=${encodeURIComponent(nonce)}`;

    return new Promise<{ ok: boolean; idToken?: string; accessToken?: string; error?: string }>((resolve) => {
      const timer = setTimeout(() => {
        if (pendingDesktopAuth?.state === nonce) {
          pendingDesktopAuth = null;
          resolve({ ok: false, error: "Tarayıcı girişi zaman aşımına uğradı." });
        }
      }, 180_000);

      pendingDesktopAuth = { state: nonce, resolve, timer };
      void shell.openExternal(authUrl);
    });
  });

  ipcMain.handle("window:setThemeOverlay", (_event, theme: "light" | "dark") => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isDark = theme === "dark";
    mainWindow.setBackgroundColor(isDark ? "#141413" : "#e9e9e6");
  });

  ipcMain.handle("window:minimize", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle("window:toggleMaximize", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle("window:close", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  ipcMain.handle("window:isMaximized", () => {
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized());
  });

  ipcMain.handle("system:getAutoLaunch", () => {
    try {
      if (!app.isPackaged && process.platform === "win32") {
        const startupLnk = path.join(
          app.getPath("appData"),
          "Microsoft",
          "Windows",
          "Start Menu",
          "Programs",
          "Startup",
          "Malik Ecosystem.lnk"
        );
        return { enabled: fs.existsSync(startupLnk), packaged: false };
      }
      const login = app.getLoginItemSettings();
      return { enabled: Boolean(login.openAtLogin), packaged: app.isPackaged };
    } catch {
      return { enabled: Boolean(getPreference<boolean>("open-at-login")), packaged: app.isPackaged };
    }
  });

  ipcMain.handle("system:setAutoLaunch", (_event, enabled: boolean) => {
    const next = Boolean(enabled);
    setPreference("open-at-login", next);
    try {
      if (!app.isPackaged && process.platform === "win32") {
        // Clear any legacy unpacked electron.exe registry entry
        try {
          app.setLoginItemSettings({ openAtLogin: false });
        } catch {
          // ignore
        }
        const startupLnk = path.join(
          app.getPath("appData"),
          "Microsoft",
          "Windows",
          "Start Menu",
          "Programs",
          "Startup",
          "Malik Ecosystem.lnk"
        );
        if (next) {
          const desktopRoot = path.resolve(__dirname, "..");
          const launcherExe = path.join(desktopRoot, "bin", "Malik Ecosystem.exe");
          const icoPath = path.resolve(__dirname, "..", "..", "..", "assets", "brand", "malik-ecosystem.ico");
          const useLauncher = fs.existsSync(launcherExe);
          fs.mkdirSync(path.dirname(startupLnk), { recursive: true });
          if (fs.existsSync(startupLnk)) {
            fs.unlinkSync(startupLnk);
          }
          const ok = shell.writeShortcutLink(startupLnk, "create", {
            target: useLauncher ? launcherExe : process.execPath,
            args: useLauncher ? "" : `"${desktopRoot}"`,
            cwd: desktopRoot,
            icon: icoPath,
            iconIndex: 0,
            description: "Malik Ecosystem"
          });
          if (!ok) {
            return { ok: false, enabled: false, error: "Başlangıç kısayolu oluşturulamadı." };
          }
        } else if (fs.existsSync(startupLnk)) {
          fs.unlinkSync(startupLnk);
        }
        return { ok: true, enabled: next };
      }

      app.setLoginItemSettings({ openAtLogin: next });
      return { ok: true, enabled: next };
    } catch (err) {
      return {
        ok: false,
        enabled: next,
        error: err instanceof Error ? err.message : "Başlangıç ayarı güncellenemedi."
      };
    }
  });

  ipcMain.handle("window:setCompactMode", (_event, compact: boolean, height?: number) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false };
    if (compact) {
      const targetH = Math.max(260, Math.min(680, Math.round(height || 296)));
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      const [, currentContentH = 0] = mainWindow.getContentSize();
      if (Math.abs(currentContentH - targetH) > 1 || mainWindow.isResizable()) {
        mainWindow.setMinimumSize(420, 260);
        mainWindow.setResizable(true);
        mainWindow.setContentSize(420, targetH, false);
        mainWindow.setResizable(false);
        mainWindow.setMaximizable(false);
        mainWindow.center();
      }
      return { ok: true };
    }
    const saved = loadWindowState();
    mainWindow.setMinimumSize(760, 540);
    mainWindow.setResizable(true);
    mainWindow.setMaximizable(true);
    mainWindow.setSize(saved.width, saved.height, true);
    mainWindow.center();
    return { ok: true };
  });

  ipcMain.handle("system:getCloseToTray", () => {
    return { enabled: getCloseToTrayEnabled() };
  });

  ipcMain.handle("system:setCloseToTray", (_event, enabled: boolean) => {
    const next = Boolean(enabled);
    setPreference("close-to-tray", next);
    ensureTray();
    return { ok: true, enabled: next };
  });

  ipcMain.handle("system:getDesktopShortcut", () => {
    if (process.platform !== "win32") return { enabled: false };
    const lnkPath = path.join(app.getPath("desktop"), "Malik Ecosystem.lnk");
    return { enabled: fs.existsSync(lnkPath) };
  });

  ipcMain.handle("system:setDesktopShortcut", (_event, enabled: boolean) => {
    if (process.platform !== "win32") return { ok: true, enabled: false };
    const next = Boolean(enabled);
    const lnkPath = path.join(app.getPath("desktop"), "Malik Ecosystem.lnk");
    try {
      if (next) {
        const icoPath = app.isPackaged
          ? path.join(__dirname, "..", "brand", "malik-ecosystem.ico")
          : path.resolve(__dirname, "..", "..", "..", "assets", "brand", "malik-ecosystem.ico");
        const ok = shell.writeShortcutLink(lnkPath, "create", {
          target: process.execPath,
          cwd: path.dirname(process.execPath),
          icon: fs.existsSync(icoPath) ? icoPath : process.execPath,
          iconIndex: 0,
          description: "Malik Ecosystem"
        });
        return { ok, enabled: ok };
      }
      if (fs.existsSync(lnkPath)) {
        fs.unlinkSync(lnkPath);
      }
      return { ok: true, enabled: false };
    } catch (err) {
      return {
        ok: false,
        enabled: fs.existsSync(lnkPath),
        error: err instanceof Error ? err.message : "Masaüstü kısayolu güncellenemedi."
      };
    }
  });

  ipcMain.handle("system:uninstallSelf", () => {
    if (!app.isPackaged || process.platform !== "win32") {
      return {
        ok: false,
        error: "Kendini kaldırma yalnızca kurulu Windows (.exe) uygulamasında çalışır."
      };
    }
    const exeDir = path.dirname(app.getPath("exe"));
    const uninstaller = path.join(exeDir, "Uninstall Malik Ecosystem.exe");
    if (!fs.existsSync(uninstaller)) {
      return { ok: false, error: "Kaldırma dosyası bulunamadı." };
    }
    try {
      const child = spawn(uninstaller, ["/S"], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
      });
      child.unref();
      isQuitting = true;
      setTimeout(() => app.quit(), 150);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Kaldırma başlatılamadı."
      };
    }
  });
}

const ZOOM_MIN = -3;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.5;

/**
 * Browser-like zoom for the frameless window: Ctrl + mouse wheel, Ctrl + / Ctrl - / Ctrl 0.
 * Guards against ghost zoom-changed events when switching apps (Alt+Tab / unfocused wheel)
 * and restores the persisted zoom level cleanly on load/show/focus.
 */
function setupZoom(window: BrowserWindow) {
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

function createMainWindow(): BrowserWindow {
  const iconPath = getBrandIconPath();

  const savedBounds = loadWindowState();
  const savedTheme = getPreference<string>("theme") === "dark" ? "dark" : "light";
  const savedSidebarOpen = getPreference<boolean>("sidebar-open") !== false;
  const needsOnboarding = app.isPackaged && getPreference<boolean>("onboarding-done") !== true;

  const window = new BrowserWindow({
    width: needsOnboarding ? 420 : savedBounds.width,
    height: needsOnboarding ? 296 : savedBounds.height,
    x: needsOnboarding ? undefined : savedBounds.x,
    y: needsOnboarding ? undefined : savedBounds.y,
    minWidth: needsOnboarding ? 420 : 760,
    minHeight: needsOnboarding ? 280 : 540,
    resizable: !needsOnboarding,
    maximizable: !needsOnboarding,
    center: needsOnboarding,
    title: "Malik Ecosystem",
    icon: iconPath,
    backgroundColor: savedTheme === "dark" ? "#141413" : "#e9e9e6",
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
  if (!needsOnboarding) {
    trackWindowState(window);
  }
  setupZoom(window);

  window.once("ready-to-show", () => {
    if (!needsOnboarding && savedBounds.isMaximized) {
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

  window.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    console.error(`[desktop] Failed to load UI (${errorCode}): ${errorDescription}`);
    if (app.isPackaged && activeUiSource === "ota" && !otaRollbackAttempted) {
      otaRollbackAttempted = true;
      const rb = rollbackDesktopOta(getDesktopOtaRootDir(), getBuiltinWebDistDir());
      activeOtaVersion = rb.activeVersion;
      activeUiSource = rb.activeVersion ? "ota" : "builtin";
      setLocalStaticRoot(rb.activeDir);
      void startLocalStaticServer(rb.activeDir).then((url) => {
        if (!window.isDestroyed()) {
          void window.loadURL(url);
        }
      });
      return;
    }
    window.show();
  });

  // Allow Firebase / Google OAuth popups inside a clean sandboxed Electron window,
  // and open all other external HTTP(S) links in the OS default browser.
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
    void startLocalStaticServer(resolved.dir).then((url) => window.loadURL(url));
    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch(() => undefined);
    }, 3000);
  } else if (DEV_SERVER_URL) {
    void window.loadURL(DEV_SERVER_URL);
  } else {
    const distDir = path.resolve(__dirname, "..", "..", "ecosystem", "dist");
    void startLocalStaticServer(distDir).then((url) => window.loadURL(url));
  }

  return window;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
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
    // Strip Electron token from User-Agent for Google OAuth so accounts.google.com allows Sign-In popups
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
    setupAutoUpdater();
    setupEcosystemIpc();
    ensureTray();
    createMainWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on("before-quit", () => {
    isQuitting = true;
    destroyTray();
    if (localUiServer) {
      try {
        localUiServer.close();
      } catch {
        // ignore close errors
      }
      localUiServer = null;
    }
    stopAllDownloads();
    stopMacroEngine();
    void stopLocalDropServer();
    closeDatabase();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && !getCloseToTrayEnabled()) {
      app.quit();
    }
  });
}
