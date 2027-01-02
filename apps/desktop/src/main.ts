import Module from "node:module";
import path from "node:path";
import { app } from "electron";
import type { DesktopBootstrapContext } from "./appMain";
import {
  clearDesktopBootPending,
  markDesktopBootPending,
  resolveActiveDesktopRuntime,
  rollbackDesktopOta
} from "./desktopOta";

/**
 * Immutable Thin Electron Bootstrapper ("Son .exe"):
 * - In development, boots local `./appMain` directly.
 * - In packaged builds, checks `userData/ota` for a newer SHA-256 verified
 *   `desktop-dist/appMain.js` runtime bundle and loads it with full node_modules
 *   + `@malik/shared` resolution and automatic crash-loop rollback to builtin.
 */
const builtinDesktopDistDir = __dirname;
const builtinWebDistDir = path.join(__dirname, "..", "web-dist");
const builtinNodeModulesDir = path.join(__dirname, "..", "node_modules");
const brandIconPath = app.isPackaged
  ? path.join(__dirname, "..", "brand", "logo-circle.png")
  : path.resolve(__dirname, "..", "..", "..", "assets", "brand", "logo-circle.png");
const otaRootDir = path.join(app.getPath("userData"), "ota");

function installOtaModuleResolver(otaDesktopDir: string, otaSharedDir: string | null): void {
  const modApi = Module as unknown as {
    _resolveFilename: (
      request: string,
      parent: NodeModule | undefined,
      isMain: boolean,
      options?: { paths?: string[] }
    ) => string;
  };
  const originalResolve = modApi._resolveFilename;
  const normalizedOtaDir = path.resolve(otaDesktopDir).toLowerCase();

  modApi._resolveFilename = function resolveWithOtaFallback(request, parent, isMain, options) {
    // Redirect `@malik/shared` inside OTA desktop-dist to the OTA's own compiled shared bundle if present
    if (request === "@malik/shared" && otaSharedDir) {
      const parentFile = parent?.filename?.toLowerCase() ?? "";
      if (parentFile.startsWith(normalizedOtaDir)) {
        try {
          return originalResolve.call(this, otaSharedDir, parent, isMain, options);
        } catch {
          // Fall back to builtin @malik/shared
        }
      }
    }

    try {
      return originalResolve.call(this, request, parent, isMain, options);
    } catch (err) {
      // Allow OTA JS files outside app.asar to resolve bundled deps (sql.js, msedge-tts, electron-updater, @malik/shared)
      const parentFile = parent?.filename?.toLowerCase() ?? "";
      if (parentFile.startsWith(normalizedOtaDir)) {
        const extraPaths = [...(options?.paths ?? []), builtinNodeModulesDir];
        return originalResolve.call(this, request, parent, isMain, {
          ...options,
          paths: extraPaths
        });
      }
      throw err;
    }
  };
}

function bootBuiltin(): void {
  const ctx: DesktopBootstrapContext = {
    builtinDesktopDistDir,
    builtinWebDistDir,
    brandIconPath,
    otaRootDir,
    runtimeSource: "builtin",
    runtimeVersion: null
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const builtinMod = require("./appMain") as {
    startDesktopApp: (context: DesktopBootstrapContext) => void;
  };
  builtinMod.startDesktopApp(ctx);
}

if (!app.isPackaged) {
  bootBuiltin();
} else {
  const resolved = resolveActiveDesktopRuntime(
    otaRootDir,
    builtinDesktopDistDir,
    builtinWebDistDir,
    app.getVersion()
  );

  if (resolved.source === "ota" && resolved.version) {
    markDesktopBootPending(otaRootDir, resolved.version);
    installOtaModuleResolver(resolved.dir, resolved.sharedDir);
    try {
      const otaEntry = path.join(resolved.dir, "appMain.js");
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const otaMod = require(otaEntry) as {
        startDesktopApp?: (context: DesktopBootstrapContext) => void;
      };
      if (typeof otaMod.startDesktopApp !== "function") {
        throw new Error("OTA desktop-dist/appMain.js does not export startDesktopApp");
      }
      otaMod.startDesktopApp({
        builtinDesktopDistDir,
        builtinWebDistDir,
        brandIconPath,
        otaRootDir,
        runtimeSource: "ota",
        runtimeVersion: resolved.version
      });
    } catch (err) {
      console.error("[desktop] Failed to boot OTA desktop runtime, rolling back to builtin:", err);
      clearDesktopBootPending(otaRootDir);
      rollbackDesktopOta(otaRootDir, builtinWebDistDir);
      bootBuiltin();
    }
  } else {
    bootBuiltin();
  }
}
