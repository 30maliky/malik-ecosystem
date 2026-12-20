import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ecosystemRoot = path.resolve(__dirname, "..");
const outRoot = path.join(ecosystemRoot, "public", "offline-hubs");

function resolveHubsRoot() {
  const candidates = [
    process.env.MALIK_DATA_DIR ? path.join(process.env.MALIK_DATA_DIR, "hubs") : null,
    path.join(os.homedir(), "Documents", "MalikEcosystem", "hubs"),
    path.join(os.homedir(), "OneDrive", "Documents", "MalikEcosystem", "hubs")
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

function copyDirFlat(srcDir, dstDir, allowedExt) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (allowedExt && !allowedExt.has(path.extname(entry.name).toLowerCase())) continue;
    fs.copyFileSync(path.join(srcDir, entry.name), path.join(dstDir, entry.name));
    count++;
  }
  return count;
}

function readJsonStripBom(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

const hubsRoot = resolveHubsRoot();
if (!hubsRoot) {
  console.log("[offline-hubs] Canlı MalikEcosystem/hubs klasörü bulunamadı; mevcut offline-hubs korunuyor.");
  process.exit(0);
}

// Farsça Hub
const farscaCurriculum = path.join(hubsRoot, "farsca", "curriculum.json");
if (fs.existsSync(farscaCurriculum)) {
  const farscaOut = path.join(outRoot, "farsca");
  fs.mkdirSync(farscaOut, { recursive: true });
  fs.copyFileSync(farscaCurriculum, path.join(farscaOut, "curriculum.json"));
  console.log("[offline-hubs] Farsça curriculum.json paketlendi.");
}
