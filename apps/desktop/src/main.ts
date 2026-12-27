import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { app, BrowserWindow, ipcMain, Menu, nativeImage, session, shell, Tray } from "electron";
import { autoUpdater } from "electron-updater";
import { closeDatabase, getPreference, initDatabase, registerDatabaseIpc, setPreference } from "./database";
import {
  downloadAndStageDesktopOta,
  fetchDesktopOtaManifest,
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
  codeVerifier?: string;
  redirectUri?: string;
  clientId?: string;
  clientSecret?: string;
  resolve: (res: { ok: boolean; idToken?: string; accessToken?: string; error?: string }) => void;
  timer: NodeJS.Timeout;
} | null = null;

function readOAuthFromEnvFile(filePath: string): { clientId: string; clientSecret: string } | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    let clientId = "";
    let clientSecret = "";
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (k === "GOOGLE_DESKTOP_CLIENT_ID") clientId = v;
      else if (k === "GOOGLE_DESKTOP_CLIENT_SECRET") clientSecret = v;
    }
    if (clientId && clientSecret) return { clientId, clientSecret };
  } catch {
    // ignore unreadable env file
  }
  return null;
}

function loadDesktopOAuthConfig(): { clientId: string; clientSecret: string } | null {
  const envId = (process.env.GOOGLE_DESKTOP_CLIENT_ID || "").trim();
  const envSecret = (process.env.GOOGLE_DESKTOP_CLIENT_SECRET || "").trim();
  if (envId && envSecret) return { clientId: envId, clientSecret: envSecret };
  try {
    const cfgPath = path.join(__dirname, "oauth-config.json");
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as {
        clientId?: string;
        clientSecret?: string;
      };
      if (parsed.clientId?.trim() && parsed.clientSecret?.trim()) {
        return { clientId: parsed.clientId.trim(), clientSecret: parsed.clientSecret.trim() };
      }
    }
  } catch {
    // ignore malformed config
  }
  if (!app.isPackaged) {
    const localCandidates = [
      path.resolve(__dirname, "..", ".env.local"),
      path.resolve(__dirname, "..", "..", "..", ".env.local")
    ];
    for (const candidate of localCandidates) {
      const found = readOAuthFromEnvFile(candidate);
      if (found) return found;
    }
  }
  return null;
}

function buildOAuthResultHtml(ok: boolean, message: string): string {
  const safeMsg = message.replace(/[<>&"]/g, "");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"/><title>Malik Ecosystem</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#141413;color:#f3f3f0;font-family:Inter,-apple-system,Segoe UI,sans-serif;text-align:center}p{font-size:14px;color:#9b9b96}</style></head><body><div><h3 style="margin:0 0 8px;color:${ok ? "#ff9000" : "#ef4444"}">${ok ? "Giriş tamamlandı" : "Giriş başarısız"}</h3><p>${safeMsg}</p></div>${ok ? "<script>setTimeout(function(){try{window.close();}catch(e){}},350);</script>" : ""}</body></html>`;
}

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
          path.join(app.getPath("documents"), "MalikEcosystem", "gym-media")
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
          const stream = fs.createReadStream(mediaFile, { start, end });
          stream.on("error", () => {
            if (!res.destroyed) res.destroy();
          });
          stream.pipe(res);
          return;
        }
        res.setHeader("Content-Length", String(stat.size));
        const stream = fs.createReadStream(mediaFile);
        stream.on("error", () => {
          if (!res.destroyed) res.destroy();
        });
        stream.pipe(res);
        return;
      }

      if (reqUrl === "/__google_oauth_cb") {
        const hostHeader = String(req.headers.host || "");
        if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader)) {
          res.statusCode = 403;
          res.end("Forbidden host");
          return;
        }
        const parsedCb = new URL(req.url ?? "/", `http://${hostHeader}`);
        const code = parsedCb.searchParams.get("code") || "";
        const state = parsedCb.searchParams.get("state") || "";
        const oauthErr = parsedCb.searchParams.get("error") || "";

        if (!pendingDesktopAuth || !state || state !== pendingDesktopAuth.state) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(buildOAuthResultHtml(false, "Geçersiz veya süresi dolmuş oturum isteği."));
          return;
        }

        const pending = pendingDesktopAuth;
        pendingDesktopAuth = null;
        clearTimeout(pending.timer);

        if (oauthErr || !code) {
          pending.resolve({
            ok: false,
            error: oauthErr === "access_denied" ? "Google girişi iptal edildi." : `Google giriş hatası: ${oauthErr || "kod alınamadı"}`
          });
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(buildOAuthResultHtml(false, "Bu sekmeyi kapatıp uygulamaya dönebilirsin."));
          showMainWindow();
          return;
        }

        void (async () => {
          try {
            const tokenParams = new URLSearchParams({
              code,
              client_id: pending.clientId || "",
              client_secret: pending.clientSecret || "",
              redirect_uri: pending.redirectUri || "",
              grant_type: "authorization_code",
              code_verifier: pending.codeVerifier || ""
            });
            const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: tokenParams.toString()
            });
            const tokenJson = (await tokenResp.json()) as {
              id_token?: string;
              access_token?: string;
              error_description?: string;
              error?: string;
            };
            if (!tokenResp.ok || (!tokenJson.id_token && !tokenJson.access_token)) {
              pending.resolve({
                ok: false,
                error: tokenJson.error_description || tokenJson.error || "Google kimlik belirteci alınamadı."
              });
              res.statusCode = 200;
              res.setHeader("Content-Type", "text/html; charset=utf-8");
              res.end(buildOAuthResultHtml(false, "Token doğrulanamadı. Bu sekmeyi kapatabilirsin."));
              showMainWindow();
              return;
            }
            pending.resolve({
              ok: true,
              idToken: tokenJson.id_token,
              accessToken: tokenJson.access_token
            });
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end(buildOAuthResultHtml(true, "Malik Ecosystem'e yönlendiriliyorsun, bu sekmeyi kapatabilirsin."));
            showMainWindow();
          } catch (err) {
            pending.resolve({
              ok: false,
              error: err instanceof Error ? err.message : "Google token değişimi başarısız oldu."
            });
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end(buildOAuthResultHtml(false, "Bağlantı hatası. Bu sekmeyi kapatabilirsin."));
            showMainWindow();
          }
        })();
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
        res.setHeader(
          "Content-Security-Policy",
          [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https: http://127.0.0.1:* http://localhost:*",
            "media-src 'self' data: blob: https: http://127.0.0.1:* http://localhost:*",
            "font-src 'self' data:",
            "connect-src 'self' https: http://127.0.0.1:* http://localhost:* http://192.168.*:* http://10.*:* http://172.*:* wss:",
            "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://*.web.app",
            "object-src 'none'",
            "base-uri 'self'",
            "frame-ancestors 'none'"
          ].join("; ")
        );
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
    const oauthCfg = loadDesktopOAuthConfig();

    if (oauthCfg) {
      // RFC 8252 Direct Loopback PKCE: Chrome opens accounts.google.com directly with zero intermediate pages
      const codeVerifier = crypto.randomBytes(32).toString("base64url");
      const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
      const redirectUri = `http://127.0.0.1:${localUiPort}/__google_oauth_cb`;
      const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      googleAuthUrl.searchParams.set("client_id", oauthCfg.clientId);
      googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
      googleAuthUrl.searchParams.set("response_type", "code");
      googleAuthUrl.searchParams.set("scope", "openid email profile");
      googleAuthUrl.searchParams.set("state", nonce);
      googleAuthUrl.searchParams.set("code_challenge", codeChallenge);
      googleAuthUrl.searchParams.set("code_challenge_method", "S256");
      googleAuthUrl.searchParams.set("prompt", "select_account");

      return new Promise<{ ok: boolean; idToken?: string; accessToken?: string; error?: string }>((resolve) => {
        const timer = setTimeout(() => {
          if (pendingDesktopAuth?.state === nonce) {
            pendingDesktopAuth = null;
            resolve({ ok: false, error: "Tarayıcı girişi zaman aşımına uğradı." });
          }
        }, 180_000);

        pendingDesktopAuth = {
          state: nonce,
          codeVerifier,
          redirectUri,
          clientId: oauthCfg.clientId,
          clientSecret: oauthCfg.clientSecret,
          resolve,
          timer
        };
        void shell.openExternal(googleAuthUrl.toString());
      });
    }

    // Yerel geliştirme ortamında GOOGLE_DESKTOP_CLIENT_ID/SECRET yoksa kaldırılan
    // ?desktop_auth_state köprüsüne yönlendirmek yerine Electron içi Google popup'ına düş.
    return { ok: false, fallbackPopup: true };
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

  ipcMain.handle("system:getCloseToTray", () => {
    return { enabled: getCloseToTrayEnabled() };
  });

  ipcMain.handle("system:setCloseToTray", (_event, enabled: boolean) => {
    const next = Boolean(enabled);
    setPreference("close-to-tray", next);
    ensureTray();
    return { ok: true, enabled: next };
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
  const savedTheme = getPreference<string>("theme") === "light" ? "light" : "dark";
  const savedSidebarOpen = getPreference<boolean>("sidebar-open") !== false;

  const window = new BrowserWindow({
    width: savedBounds.width,
    height: savedBounds.height,
    x: savedBounds.x,
    y: savedBounds.y,
    minWidth: 760,
    minHeight: 540,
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
  trackWindowState(window);
  setupZoom(window);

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
    void startLocalStaticServer(rb.activeDir).then((url) => {
      if (!window.isDestroyed()) {
        void window.loadURL(url);
      }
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

  // Boot heartbeat: if an OTA bundle serves HTTP 200 index.html but fails to boot React (white screen),
  // automatically roll back to the previous known-good bundle or builtin UI.
  window.webContents.on("did-finish-load", () => {
    if (!app.isPackaged || activeUiSource !== "ota" || otaRollbackAttempted) return;
    setTimeout(() => {
      if (window.isDestroyed() || activeUiSource !== "ota" || otaRollbackAttempted) return;
      void window.webContents
        .executeJavaScript("Boolean(window.__MALIK_APP_BOOTED__)", true)
        .then((booted) => {
          if (!booted) {
            triggerOtaRollback("boot-heartbeat-timeout");
          }
        })
        .catch(() => {
          triggerOtaRollback("boot-heartbeat-eval-error");
        });
    }, 8_000);
  });

  const isAllowedAppNavigation = (targetUrl: string): boolean => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === "file:") return true;
      return (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
      );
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

    // İlk kurulum varsayılanları: karanlık mod, PC açılınca başlat ve sistem tepsisi açık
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

    // Pencere açılmadan önce daha yeni OTA varsa sessizce indirip doğrudan güncel sürümden başlat
    if (app.isPackaged) {
      try {
        const otaRoot = getDesktopOtaRootDir();
        const current = resolveActiveWebDistDir(otaRoot, getBuiltinWebDistDir(), app.getVersion());
        const manifest = await fetchDesktopOtaManifest(undefined, 3500);
        if (manifest && isNewerOtaVersion(manifest.version, current.version || app.getVersion())) {
          await downloadAndStageDesktopOta(otaRoot, manifest);
        }
      } catch {
        // Çevrimdışıysa mevcut paketle anında devam et
      }
    }

    setupAutoUpdater();
    setupEcosystemIpc();
    ensureTray();
    createMainWindow();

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
    if (localUiServer) {
      try {
        localUiServer.close();
      } catch {
        // ignore close errors
      }
      localUiServer = null;
    }
    stopAllDownloads();
    stopAllEngineProcesses();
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
