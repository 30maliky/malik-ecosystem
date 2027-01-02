import fs from "node:fs";
import path from "node:path";
import { app, type BrowserWindow, ipcMain, nativeTheme, shell } from "electron";
import { themes } from "@malik/shared";
import { broadcastThemeToQuickWindow } from "../clipboard";
import { getPreference, setPreference } from "../database";

export interface SystemIpcDeps {
  getWindow: () => BrowserWindow | null;
  getCloseToTrayEnabled: () => boolean;
  ensureTray: () => void;
  distDir: string;
}

export function registerSystemAndWindowIpc(deps: SystemIpcDeps): void {
  ipcMain.handle("window:setThemeOverlay", (_event, theme: "light" | "dark") => {
    nativeTheme.themeSource = theme;
    broadcastThemeToQuickWindow(theme);
    const win = deps.getWindow();
    if (!win || win.isDestroyed()) return;
    win.setBackgroundColor(themes[theme].canvas);
  });

  ipcMain.handle("window:minimize", () => {
    const win = deps.getWindow();
    if (win && !win.isDestroyed()) win.minimize();
  });

  ipcMain.handle("window:toggleMaximize", () => {
    const win = deps.getWindow();
    if (!win || win.isDestroyed()) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });

  ipcMain.handle("window:close", () => {
    const win = deps.getWindow();
    if (win && !win.isDestroyed()) win.close();
  });

  ipcMain.handle("window:isMaximized", () => {
    const win = deps.getWindow();
    return Boolean(win && !win.isDestroyed() && win.isMaximized());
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
          const desktopRoot = path.resolve(deps.distDir, "..");
          const launcherExe = path.join(desktopRoot, "bin", "Malik Ecosystem.exe");
          const icoPath = path.resolve(
            deps.distDir,
            "..",
            "..",
            "..",
            "assets",
            "brand",
            "malik-ecosystem.ico"
          );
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
    return { enabled: deps.getCloseToTrayEnabled() };
  });

  ipcMain.handle("system:setCloseToTray", (_event, enabled: boolean) => {
    const next = Boolean(enabled);
    setPreference("close-to-tray", next);
    deps.ensureTray();
    return { ok: true, enabled: next };
  });
}
