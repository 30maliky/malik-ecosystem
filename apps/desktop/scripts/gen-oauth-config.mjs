import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(desktopRoot, "..", "..");
const distDir = path.resolve(desktopRoot, "dist");
const outPath = path.join(distDir, "oauth-config.json");

function readOAuthFromEnvFile(filePath) {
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

let clientId = (process.env.GOOGLE_DESKTOP_CLIENT_ID || "").trim();
let clientSecret = (process.env.GOOGLE_DESKTOP_CLIENT_SECRET || "").trim();

if (!clientId || !clientSecret) {
  const candidates = [
    path.join(desktopRoot, ".env.local"),
    path.join(repoRoot, ".env.local")
  ];
  for (const candidate of candidates) {
    const found = readOAuthFromEnvFile(candidate);
    if (found) {
      clientId = found.clientId;
      clientSecret = found.clientSecret;
      break;
    }
  }
}

fs.mkdirSync(distDir, { recursive: true });

if (clientId && clientSecret) {
  fs.writeFileSync(
    outPath,
    JSON.stringify({ clientId, clientSecret }, null, 2) + "\n",
    "utf8"
  );
  console.log("[oauth-config] Generated dist/oauth-config.json.");
} else if (fs.existsSync(outPath)) {
  fs.rmSync(outPath, { force: true });
}
