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

// 1. Fizik Hub
const fizikSrc = path.join(hubsRoot, "fizik");
if (fs.existsSync(fizikSrc)) {
  const fizikOut = path.join(outRoot, "fizik");
  fs.mkdirSync(fizikOut, { recursive: true });

  const indexPath = path.join(fizikSrc, "index.json");
  const index = fs.existsSync(indexPath) ? readJsonStripBom(indexPath) : null;

  const topics = {};
  const topicsDir = path.join(fizikSrc, "topics");
  if (fs.existsSync(topicsDir)) {
    for (const file of fs.readdirSync(topicsDir)) {
      if (!file.endsWith(".json")) continue;
      try {
        const parsed = readJsonStripBom(path.join(topicsDir, file));
        const id = parsed?.id || path.basename(file, ".json");
        topics[id] = parsed;
      } catch (err) {
        console.warn(`[offline-hubs] Skipping invalid topic ${file}:`, err instanceof Error ? err.message : err);
      }
    }
  }

  fs.writeFileSync(
    path.join(fizikOut, "bundle.json"),
    JSON.stringify({ index, topics }),
    "utf8"
  );

  const animCount = copyDirFlat(
    path.join(fizikSrc, "animations"),
    path.join(fizikOut, "animations"),
    new Set([".html", ".htm"])
  );
  const mediaCount = copyDirFlat(
    path.join(fizikSrc, "media"),
    path.join(fizikOut, "media"),
    new Set([".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif"])
  );

  console.log(
    `[offline-hubs] Fizik paketlendi: ${Object.keys(topics).length} konu, ${animCount} animasyon, ${mediaCount} medya.`
  );
}

// 2. Farsça Hub
const farscaCurriculum = path.join(hubsRoot, "farsca", "curriculum.json");
if (fs.existsSync(farscaCurriculum)) {
  const farscaOut = path.join(outRoot, "farsca");
  fs.mkdirSync(farscaOut, { recursive: true });
  fs.copyFileSync(farscaCurriculum, path.join(farscaOut, "curriculum.json"));
  console.log("[offline-hubs] Farsça curriculum.json paketlendi.");
}
