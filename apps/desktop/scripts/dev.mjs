/**
 * Zero-dependency unified desktop dev launcher:
 * 1. Starts `@malik/ecosystem` Vite dev server (if not already listening on 5173)
 * 2. Waits until http://localhost:5173 responds
 * 3. Launches Electron GUI cleanly (stripping ELECTRON_RUN_AS_NODE)
 * 4. Tears down Vite automatically when Electron closes
 */

import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const electronBinary = require("electron");
const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(desktopRoot, "..", "..");
const targetUrl = process.env.DESKTOP_URL ?? "http://localhost:5173";

function isServerReady(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode !== undefined && res.statusCode < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerReady(url)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Vite dev sunucusu ${url} adresinde zamanında başlamadı.`);
}

async function main() {
  let viteChild = null;
  const alreadyRunning = await isServerReady(targetUrl);

  if (!alreadyRunning) {
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    viteChild = spawn(npmCmd, ["run", "dev", "--workspace=@malik/ecosystem"], {
      cwd: repoRoot,
      stdio: "inherit",
      shell: process.platform === "win32"
    });
    await waitForServer(targetUrl);
  }

  const env = { ...process.env, DESKTOP_URL: targetUrl };
  delete env.ELECTRON_RUN_AS_NODE;

  const electronChild = spawn(String(electronBinary), [desktopRoot], {
    stdio: "inherit",
    windowsHide: false,
    env
  });

  const cleanup = () => {
    if (viteChild && !viteChild.killed) {
      viteChild.kill();
    }
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  electronChild.on("close", (code) => {
    cleanup();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error("[dev:desktop]", err);
  process.exit(1);
});
