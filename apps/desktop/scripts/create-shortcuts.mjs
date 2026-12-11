/**
 * Generates a crisp PNG-embedded Windows .ico from `assets/brand/logo-circle.png`
 * and creates native Desktop + Start Menu shortcuts pointing directly to Electron GUI
 * (zero console window, always launches the latest `apps/ecosystem/dist` build).
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(desktopRoot, "..", "..");
const pngPath = path.join(repoRoot, "assets", "brand", "logo-circle.png");
const icoPath = path.join(repoRoot, "assets", "brand", "malik-ecosystem.ico");
const launcherExe = path.join(desktopRoot, "bin", "Malik Ecosystem.exe");
const launcherSrc = path.join(desktopRoot, "scripts", "MalikLauncher.cs");

function writePngAsIco(srcPng, destIco) {
  const png = fs.readFileSync(srcPng);
  // Read PNG dimensions from IHDR chunk (bytes 16..23)
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);

  // ICO header (6 bytes) + 1 directory entry (16 bytes) + PNG payload
  const header = Buffer.alloc(6 + 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (icon)
  header.writeUInt16LE(1, 4); // count = 1

  header.writeUInt8(width >= 256 ? 0 : width, 6);
  header.writeUInt8(height >= 256 ? 0 : height, 7);
  header.writeUInt8(0, 8); // color palette
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(png.length, 14); // image size
  header.writeUInt32LE(22, 18); // offset to PNG data

  fs.writeFileSync(destIco, Buffer.concat([header, png]));
}

function buildNativeLauncher() {
  const csc = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe";
  fs.mkdirSync(path.dirname(launcherExe), { recursive: true });
  execFileSync(
    csc,
    [
      "/nologo",
      "/target:winexe",
      "/optimize+",
      `/win32icon:${icoPath}`,
      `/out:${launcherExe}`,
      launcherSrc
    ],
    { stdio: "inherit" }
  );
  console.log(`[shortcut] Native launcher built: ${launcherExe}`);
}

function createWindowsShortcut(lnkPath) {
  const esc = (s) => s.replace(/'/g, "''");
  const psScript = `
$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut('${esc(lnkPath)}')
$sc.TargetPath = '${esc(launcherExe)}'
$sc.WorkingDirectory = '${esc(desktopRoot)}'
$sc.IconLocation = '${esc(icoPath)},0'
$sc.Description = 'Malik Ecosystem'
$sc.Save()
`;
  execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psScript], {
    stdio: "inherit"
  });
}

function main() {
  if (process.platform !== "win32") {
    console.error("Bu script yalnızca Windows için kısayol oluşturur.");
    process.exit(1);
  }

  writePngAsIco(pngPath, icoPath);
  console.log(`[shortcut] Icon created: ${icoPath}`);

  buildNativeLauncher();

  const desktopShortcut = path.join(os.homedir(), "Desktop", "Malik Ecosystem.lnk");
  const startMenuShortcut = path.join(
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    "Malik Ecosystem.lnk"
  );

  createWindowsShortcut(desktopShortcut);
  console.log(`[shortcut] Desktop: ${desktopShortcut}`);

  createWindowsShortcut(startMenuShortcut);
  console.log(`[shortcut] Start Menu: ${startMenuShortcut}`);
}

main();
