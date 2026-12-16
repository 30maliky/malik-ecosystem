import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Dev-only middleware that serves locally built desktop/mobile installers from
 * `apps/desktop/release` without copying large binaries into `apps/web/dist`.
 */
function localReleaseDownloadsPlugin(): Plugin {
  const releaseDir = path.resolve(__dirname, "../desktop/release");
  const versionFile = path.resolve(__dirname, "../../assets/brand/version.json");

  function findLatestFile(predicate: (name: string) => boolean): string | null {
    if (!fs.existsSync(releaseDir)) return null;
    const files = fs.readdirSync(releaseDir).filter(predicate);
    return files[0] ?? null;
  }

  return {
    name: "malik-local-release-downloads",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqPath = (req.url ?? "").split("?")[0] ?? "";

        if (reqPath === "/version.json" && fs.existsSync(versionFile)) {
          try {
            const manifest = JSON.parse(fs.readFileSync(versionFile, "utf8")) as {
              downloads?: { windows?: string; macos?: string; android?: string };
            };
            const winSetup =
              findLatestFile((f) => /Setup.*\.exe$/i.test(f)) ??
              findLatestFile((f) => /\.exe$/i.test(f) && !/uninstaller/i.test(f));
            const macDmg = findLatestFile((f) => /\.dmg$/i.test(f));

            manifest.downloads = {
              ...manifest.downloads,
              windows: manifest.downloads?.windows || (winSetup ? `/local-releases/${encodeURIComponent(winSetup)}` : ""),
              macos: manifest.downloads?.macos || (macDmg ? `/local-releases/${encodeURIComponent(macDmg)}` : "")
            };

            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify(manifest));
            return;
          } catch {
            // fall through to static file
          }
        }

        if (reqPath.startsWith("/local-releases/")) {
          const fileName = decodeURIComponent(reqPath.slice("/local-releases/".length));
          if (!fileName || fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
            res.statusCode = 400;
            res.end("Invalid file");
            return;
          }
          const fullPath = path.join(releaseDir, fileName);
          if (fs.existsSync(fullPath)) {
            const stat = fs.statSync(fullPath);
            res.setHeader("Content-Type", "application/octet-stream");
            res.setHeader("Content-Length", String(stat.size));
            res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
            fs.createReadStream(fullPath).pipe(res);
            return;
          }
        }

        next();
      });
    }
  };
}

/**
 * Copies pre-bundled offline hub data (`apps/ecosystem/public/offline-hubs`) into `dist/offline-hubs`
 * because `publicDir` is overridden to `../../assets/brand`.
 */
function copyOfflineHubsPlugin(): Plugin {
  const srcDir = path.resolve(__dirname, "public/offline-hubs");
  const outDir = path.resolve(__dirname, "dist/offline-hubs");

  return {
    name: "malik-copy-offline-hubs",
    closeBundle() {
      if (fs.existsSync(srcDir)) {
        fs.cpSync(srcDir, outDir, { recursive: true, force: true });
      }
    }
  };
}

const rootPkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../package.json"), "utf8")
) as { version?: string };

export default defineConfig({
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version ?? "0.1.0"),
    __OTA_BUILD_VERSION__: JSON.stringify(process.env.VITE_OTA_VERSION || rootPkg.version || "0.1.0")
  },
  plugins: [react(), localReleaseDownloadsPlugin(), copyOfflineHubsPlugin()],
  // Single source of truth for brand logos at the monorepo root (assets/brand/)
  publicDir: path.resolve(__dirname, "../../assets/brand"),
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/scheduler")) {
            return "vendor-react";
          }
          if (id.includes("node_modules/firebase") || id.includes("node_modules/@firebase")) {
            return "vendor-firebase";
          }
          if (id.includes("node_modules/katex")) {
            return "vendor-katex";
          }
          if (id.includes("node_modules/three")) {
            return "vendor-three";
          }
          if (id.includes("node_modules/@capacitor") || id.includes("node_modules/@capgo")) {
            return "vendor-capacitor";
          }
          return undefined;
        }
      }
    }
  },
  server: {
    host: true,
    port: 5173
  }
});
