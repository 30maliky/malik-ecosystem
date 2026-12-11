import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const electronBinary = require("electron");
const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Ensure Electron always launches as a GUI app even when invoked from an Electron-based IDE terminal.
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(String(electronBinary), [desktopRoot], {
  stdio: "inherit",
  windowsHide: false,
  env
});

child.on("close", (code) => {
  process.exit(code ?? 0);
});
