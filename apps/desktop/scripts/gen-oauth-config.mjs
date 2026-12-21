import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "..", "dist");
const outPath = path.join(distDir, "oauth-config.json");

const clientId = (process.env.GOOGLE_DESKTOP_CLIENT_ID || "").trim();
const clientSecret = (process.env.GOOGLE_DESKTOP_CLIENT_SECRET || "").trim();

fs.mkdirSync(distDir, { recursive: true });

if (clientId && clientSecret) {
  fs.writeFileSync(
    outPath,
    JSON.stringify({ clientId, clientSecret }, null, 2) + "\n",
    "utf8"
  );
  console.log("[oauth-config] Generated dist/oauth-config.json from environment.");
} else if (fs.existsSync(outPath)) {
  fs.rmSync(outPath, { force: true });
}
