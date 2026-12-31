import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const DEFAULT_LOCAL_UI_PORT = 41731;

const STATIC_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf"
};

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http://127.0.0.1:* http://localhost:*",
  "media-src 'self' data: blob: https: http://127.0.0.1:* http://localhost:*",
  "font-src 'self' data:",
  "connect-src 'self' https: http://127.0.0.1:* http://localhost:* http://192.168.*:* http://10.*:* http://172.*:* wss:",
  "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://*.web.app",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'"
].join("; ");

let localUiServer: http.Server | null = null;
let localUiPort: number = DEFAULT_LOCAL_UI_PORT;
let localUiUrlPromise: Promise<string> | null = null;
let localStaticRoot = "";

export function setLocalStaticRoot(nextDir: string): void {
  localStaticRoot = path.resolve(nextDir);
}

export function getLocalUiPort(): number {
  return localUiPort;
}

export function stopLocalStaticServer(): void {
  if (!localUiServer) return;
  try {
    localUiServer.close();
  } catch {
    // ignore close errors
  }
  localUiServer = null;
}

export function startLocalStaticServer(
  distDir: string,
  onOAuthCallback: (req: http.IncomingMessage, res: http.ServerResponse) => void
): Promise<string> {
  if (!localStaticRoot) {
    setLocalStaticRoot(distDir);
  }
  if (localUiUrlPromise) return localUiUrlPromise;

  localUiUrlPromise = new Promise<string>((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = (req.url ?? "/").split("?")[0] ?? "/";

      if (reqUrl === "/__google_oauth_cb") {
        onOAuthCallback(req, res);
        return;
      }

      let rawPath = "/";
      try {
        rawPath = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
      } catch {
        res.statusCode = 400;
        res.end("Bad Request");
        return;
      }

      if (rawPath.includes("\0")) {
        res.statusCode = 400;
        res.end("Bad Request");
        return;
      }

      const currentRoot = localStaticRoot;
      const rel = rawPath === "/" ? "index.html" : rawPath.replace(/^\/+/, "");
      const candidate = path.resolve(currentRoot, rel);
      const isInsideRoot =
        candidate === currentRoot || candidate.startsWith(currentRoot + path.sep);

      let target = isInsideRoot ? candidate : path.join(currentRoot, "index.html");
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        // Fallback for relative asset paths requested from nested SPA routes (e.g. /ui-kit/assets/index.js)
        const assetsMatch = rel.match(/(?:^|\/)(assets\/.+)$/);
        if (assetsMatch?.[1]) {
          const rootAsset = path.resolve(currentRoot, assetsMatch[1]);
          if (
            rootAsset.startsWith(currentRoot + path.sep) &&
            fs.existsSync(rootAsset) &&
            !fs.statSync(rootAsset).isDirectory()
          ) {
            target = rootAsset;
          }
        }
      }

      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        const reqExt = path.extname(rel).toLowerCase();
        if (reqExt && Object.prototype.hasOwnProperty.call(STATIC_MIME, reqExt)) {
          res.statusCode = 404;
          res.end("Not Found");
          return;
        }
        target = path.join(currentRoot, "index.html");
      }

      const ext = path.extname(target).toLowerCase();
      res.setHeader("Content-Type", STATIC_MIME[ext] ?? "application/octet-stream");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      if (ext === ".html") {
        res.setHeader("Content-Security-Policy", CSP_HEADER);
        const html = fs.readFileSync(target, "utf8");
        const patched = html.includes("<base ")
          ? html
          : html.replace("<head>", '<head>\n    <base href="/" />');
        res.end(patched);
        return;
      }
      fs.createReadStream(target).pipe(res);
    });

    server.once("error", () => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : DEFAULT_LOCAL_UI_PORT;
        localUiPort = port;
        localUiServer = server;
        resolve(`http://localhost:${port}`);
      });
    });

    server.listen(DEFAULT_LOCAL_UI_PORT, "127.0.0.1", () => {
      localUiPort = DEFAULT_LOCAL_UI_PORT;
      localUiServer = server;
      resolve(`http://localhost:${DEFAULT_LOCAL_UI_PORT}`);
    });
  });

  return localUiUrlPromise;
}
