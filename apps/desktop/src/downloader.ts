import fs from "node:fs";
import path from "node:path";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { app, ipcMain, shell, type BrowserWindow } from "electron";
import {
  resolveSocialMedia,
  upgradeOriginalImageUrl,
  type DownloaderToolStatus,
  type DownloadJobRequest,
  type DownloadProgressEvent,
  type MediaInspectResult,
  type ResolverHttpFetch
} from "@malik/shared";
import { getHubDir } from "./database";
import { isPrivateOrLoopbackHost, isUncPath } from "./security";

const YTDLP_RELEASE_URL =
  "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe";

const DIRECT_FILE_EXTS = new Set([
  ".pdf",
  ".zip",
  ".rar",
  ".7z",
  ".tar",
  ".gz",
  ".mp4",
  ".mkv",
  ".webm",
  ".mp3",
  ".m4a",
  ".wav",
  ".flac",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
  ".docx",
  ".xlsx",
  ".pptx",
  ".csv",
  ".json",
  ".txt",
  ".exe",
  ".msi",
  ".apk"
]);

const UTF8_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  PYTHONUTF8: "1",
  PYTHONIOENCODING: "utf-8"
};

interface ActiveDownloadEntry {
  process?: ChildProcess;
  abort?: AbortController;
  canceled: boolean;
}

const activeJobs = new Map<string, ActiveDownloadEntry>();
let windowGetter: (() => BrowserWindow | null) | null = null;
let installingTools = false;
let installMessage: string | undefined;

// Cached binary paths & version so checkTools() never blocks the Electron main thread
let cachedYtDlpPath: string | null | undefined;
let cachedYtDlpVersion: string | null | undefined;
let cachedFfmpegPath: string | null | undefined;

function resetBinaryCache(): void {
  cachedYtDlpPath = undefined;
  cachedYtDlpVersion = undefined;
  cachedFfmpegPath = undefined;
}

function getBinDir(): string {
  const dir = path.join(getHubDir("downloader", true), "bin");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function execFileAsync(
  command: string,
  args: string[],
  timeoutMs = 5000
): Promise<{ ok: boolean; stdout: string }> {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: timeoutMs,
        env: UTF8_ENV
      },
      (err, stdout) => {
        if (err) {
          resolve({ ok: false, stdout: "" });
        } else {
          resolve({ ok: true, stdout: String(stdout || "") });
        }
      }
    );
  });
}

async function resolveBinaryAsync(name: "yt-dlp" | "ffmpeg"): Promise<string | null> {
  if (name === "yt-dlp" && cachedYtDlpPath !== undefined) {
    if (cachedYtDlpPath && fs.existsSync(cachedYtDlpPath)) return cachedYtDlpPath;
  }
  if (name === "ffmpeg" && cachedFfmpegPath !== undefined) {
    if (cachedFfmpegPath && fs.existsSync(cachedFfmpegPath)) return cachedFfmpegPath;
  }

  const exe = process.platform === "win32" ? `${name}.exe` : name;
  let found: string | null = null;

  const localPath = path.join(getHubDir("downloader", false), "bin", exe);
  if (fs.existsSync(localPath)) {
    found = localPath;
  } else if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA;
    if (localAppData) {
      const wingetLink = path.join(localAppData, "Microsoft", "WinGet", "Links", exe);
      if (fs.existsSync(wingetLink)) {
        found = wingetLink;
      }
      if (!found && name === "ffmpeg") {
        // WinGet portable packages (e.g. Gyan.FFmpeg.Essentials) live under WinGet\Packages\*\*\bin\ffmpeg.exe
        const pkgsRoot = path.join(localAppData, "Microsoft", "WinGet", "Packages");
        if (fs.existsSync(pkgsRoot)) {
          try {
            for (const pkg of fs.readdirSync(pkgsRoot)) {
              if (!pkg.toLowerCase().includes("ffmpeg")) continue;
              const pkgDir = path.join(pkgsRoot, pkg);
              for (const sub of fs.readdirSync(pkgDir, { withFileTypes: true })) {
                if (!sub.isDirectory()) continue;
                const candidate = path.join(pkgDir, sub.name, "bin", "ffmpeg.exe");
                if (fs.existsSync(candidate)) {
                  found = candidate;
                  break;
                }
              }
              if (found) break;
            }
          } catch {
            // ignore scan errors
          }
        }
      }
    }
    if (!found) {
      const res = await execFileAsync("where.exe", [exe], 3000);
      if (res.ok && res.stdout) {
        const first = res.stdout.split(/\r?\n/).find((l) => l.trim().length > 0);
        if (first) found = first.trim();
      }
    }
  } else {
    const res = await execFileAsync("which", [name], 3000);
    if (res.ok && res.stdout.trim()) {
      found = res.stdout.trim();
    }
  }

  if (name === "yt-dlp") cachedYtDlpPath = found;
  else cachedFfmpegPath = found;
  return found;
}

async function getYtDlpVersionAsync(binPath: string): Promise<string | null> {
  if (cachedYtDlpVersion !== undefined) return cachedYtDlpVersion;
  const res = await execFileAsync(binPath, ["--version"], 6000);
  cachedYtDlpVersion = res.ok && res.stdout ? res.stdout.trim().split(/\r?\n/)[0] || null : null;
  return cachedYtDlpVersion;
}

async function getToolStatusSnapshot(): Promise<DownloaderToolStatus> {
  const [ytPath, ffPath] = await Promise.all([
    resolveBinaryAsync("yt-dlp"),
    resolveBinaryAsync("ffmpeg")
  ]);
  const ytVer = ytPath ? await getYtDlpVersionAsync(ytPath) : null;
  return {
    ytDlpAvailable: Boolean(ytPath),
    ytDlpVersion: ytVer,
    ffmpegAvailable: Boolean(ffPath),
    binDir: path.join(getHubDir("downloader", false), "bin"),
    installing: installingTools,
    installMessage
  };
}

function emitProgress(evt: DownloadProgressEvent): void {
  const win = windowGetter?.();
  if (win && !win.isDestroyed()) {
    win.webContents.send("downloader:progress", evt);
  }
}

function validateHttpUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function detectPlatform(url: URL): string {
  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  if (host.includes("youtube.com") || host.includes("youtu.be")) return "YouTube";
  if (host.includes("twitter.com") || host === "x.com") return "X / Twitter";
  if (host.includes("instagram.com")) return "Instagram";
  if (host.includes("tiktok.com")) return "TikTok";
  if (host.includes("soundcloud.com")) return "SoundCloud";
  if (host.includes("vimeo.com")) return "Vimeo";
  if (host.includes("twitch.tv")) return "Twitch";
  return host;
}

function looksLikeDirectFile(url: URL): boolean {
  const ext = path.extname(url.pathname).toLowerCase();
  return DIRECT_FILE_EXTS.has(ext);
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim();
  return cleaned.slice(0, 160) || `download-${Date.now()}`;
}

function hasRealExtension(fileName: string): boolean {
  return /\.[a-z0-9]{2,5}$/i.test(fileName.trim());
}

function extFromContentType(contentType: string | null): string {
  const ct = (contentType || "").toLowerCase().split(";")[0]?.trim() || "";
  if (ct === "image/jpeg" || ct === "image/jpg") return ".jpg";
  if (ct === "image/png") return ".png";
  if (ct === "image/webp") return ".webp";
  if (ct === "image/gif") return ".gif";
  if (ct === "image/avif") return ".avif";
  if (ct === "image/svg+xml") return ".svg";
  if (ct === "video/mp4") return ".mp4";
  if (ct === "video/webm") return ".webm";
  if (ct === "audio/mpeg") return ".mp3";
  if (ct === "audio/mp4" || ct === "audio/x-m4a") return ".m4a";
  if (ct === "application/pdf") return ".pdf";
  if (ct === "application/zip") return ".zip";
  return "";
}

async function downloadFileStream(
  url: string,
  destPath: string,
  onProgress?: (pct: number, speed?: string, eta?: string) => void,
  signal?: AbortSignal
): Promise<{ size: number; filePath: string }> {
  const res = await fetch(url, {
    redirect: "follow",
    signal,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      ...(url.includes("instagram") || url.includes("fbcdn.net")
        ? { Referer: "https://www.instagram.com/" }
        : url.includes("twimg.com")
          ? { Referer: "https://x.com/" }
          : {})
    }
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} (${res.statusText || "İndirme başarısız"})`);
  }
  const resolvedDest = hasRealExtension(destPath)
    ? destPath
    : `${destPath}${extFromContentType(res.headers.get("content-type"))}`;
  const totalBytes = Number(res.headers.get("content-length") || 0);
  fs.mkdirSync(path.dirname(resolvedDest), { recursive: true });
  const tempPath = `${resolvedDest}.part`;
  const writer = fs.createWriteStream(tempPath);
  const reader = res.body.getReader();

  let downloaded = 0;
  const startedAt = Date.now();
  let lastEmit = 0;
  let streamErr: Error | null = null;
  writer.on("error", (err) => {
    streamErr = err;
  });

  try {
    while (true) {
      if (streamErr) throw streamErr;
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const ok = writer.write(Buffer.from(value));
        if (!ok) {
          await new Promise<void>((resolve, reject) => {
            if (streamErr) return reject(streamErr);
            writer.once("drain", resolve);
            writer.once("error", reject);
          });
        }
        downloaded += value.byteLength;
        const now = Date.now();
        if (onProgress && now - lastEmit >= 160) {
          lastEmit = now;
          const elapsedSec = Math.max(0.2, (now - startedAt) / 1000);
          const bps = downloaded / elapsedSec;
          const mbps = `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
          if (totalBytes > 0) {
            const pct = Math.min(99, Math.round((downloaded / totalBytes) * 100));
            const remSec = Math.max(0, Math.round((totalBytes - downloaded) / Math.max(1, bps)));
            const eta = remSec >= 60 ? `${Math.floor(remSec / 60)}dk ${remSec % 60}sn` : `${remSec}sn`;
            onProgress(pct, mbps, eta);
          } else {
            onProgress(0, mbps, undefined);
          }
        }
      }
    }
    if (streamErr) throw streamErr;
    await new Promise<void>((resolve, reject) => {
      writer.once("error", reject);
      writer.end(() => resolve());
    });
    fs.renameSync(tempPath, resolvedDest);
    return { size: downloaded, filePath: resolvedDest };
  } catch (err) {
    writer.destroy();
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // ignore
    }
    throw err;
  }
}

async function installTools(): Promise<DownloaderToolStatus> {
  if (installingTools) return getToolStatusSnapshot();
  installingTools = true;
  installMessage = "yt-dlp indiriliyor...";

  try {
    const binDir = getBinDir();
    if (!(await resolveBinaryAsync("yt-dlp"))) {
      const targetExe = path.join(binDir, "yt-dlp.exe");
      await downloadFileStream(YTDLP_RELEASE_URL, targetExe);
    }

    if (!(await resolveBinaryAsync("ffmpeg")) && process.platform === "win32") {
      installMessage = "ffmpeg kuruluyor (winget)...";
      await new Promise<void>((resolve) => {
        const child = spawn(
          "winget",
          [
            "install",
            "--id",
            "Gyan.FFmpeg.Essentials",
            "-e",
            "--accept-package-agreements",
            "--accept-source-agreements",
            "--silent"
          ],
          { windowsHide: true, stdio: "ignore" }
        );
        child.on("exit", () => resolve());
        child.on("error", () => resolve());
      });
    }
    resetBinaryCache();
    installMessage = undefined;
  } catch (err) {
    installMessage = err instanceof Error ? err.message : "Motor kurulumu başarısız oldu.";
  } finally {
    installingTools = false;
  }

  return getToolStatusSnapshot();
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number.parseInt(dec, 10)));
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re1 = new RegExp(
    `<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`,
    "i"
  );
  const match = html.match(re1) || html.match(re2);
  return match?.[1] ? decodeHtmlEntities(match[1].trim()) : null;
}

const desktopResolverFetch: ResolverHttpFetch = async ({ url, headers, timeoutMs }) => {
  const res = await fetch(url, {
    redirect: "follow",
    headers,
    signal: AbortSignal.timeout(timeoutMs ?? 12_000)
  });
  const body = await res.text();
  return {
    ok: res.ok,
    status: res.status,
    finalUrl: res.url,
    contentType: res.headers.get("content-type") ?? undefined,
    body
  };
};

async function inspectSocialPhotoFallback(
  parsed: URL,
  platform: string
): Promise<MediaInspectResult | null> {
  // 1. Unified Multi-Tier Resolver (X 3-tier, Instagram 3-tier, Reddit JSON)
  const sharedResolved = await resolveSocialMedia(parsed.toString(), desktopResolverFetch);
  if (sharedResolved) {
    return {
      ok: true,
      url: parsed.toString(),
      title: sharedResolved.title,
      uploader: sharedResolved.uploader,
      durationSec: sharedResolved.durationSec,
      thumbnail: sharedResolved.thumbnail,
      platform: sharedResolved.platform || platform,
      isDirectFile: true,
      mediaKind: sharedResolved.mediaKind,
      directUrl: sharedResolved.directUrl,
      photos: sharedResolved.photos
    };
  }

  // 2. General HTML og:image / twitter:image extractor for other websites
  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  const isInstagram = host === "instagram.com" || host === "m.instagram.com";
  const cleanIgPath = parsed.pathname.replace(/\/+$/, "");
  const igShortcodeMatch = isInstagram ? cleanIgPath.match(/^\/(?:p|reel|tv)\/([^/]+)$/i) : null;

  const candidates: Array<{ url: string; ua: string }> = [];
  if (igShortcodeMatch?.[1]) {
    const shortcode = igShortcodeMatch[1];
    candidates.push({
      url: `https://www.instagram.com/p/${shortcode}/`,
      ua: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"
    });
    candidates.push({
      url: `https://www.instagram.com/p/${shortcode}/media/?size=l`,
      ua: "Mozilla/5.0"
    });
  } else {
    candidates.push({
      url: parsed.toString(),
      ua: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"
    });
    candidates.push({
      url: parsed.toString(),
      ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    });
  }

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate.url, {
        redirect: "follow",
        headers: {
          "User-Agent": candidate.ua,
          Accept: "text/html,application/xhtml+xml,image/*"
        },
        signal: AbortSignal.timeout(12_000)
      });
      if (!res.ok) continue;
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (contentType.startsWith("image/")) {
        const finalImgUrl = res.url || candidate.url;
        const ext = contentType.includes("png")
          ? ".png"
          : contentType.includes("webp")
            ? ".webp"
            : contentType.includes("gif")
              ? ".gif"
              : ".jpg";
        const defaultName = igShortcodeMatch?.[1]
          ? `instagram_${igShortcodeMatch[1]}${ext}`
          : decodeURIComponent(path.basename(parsed.pathname)) || `fotograf${ext}`;
        return {
          ok: true,
          url: parsed.toString(),
          title: defaultName,
          thumbnail: finalImgUrl,
          platform,
          isDirectFile: true,
          mediaKind: "image",
          directUrl: finalImgUrl
        };
      }
      if (!contentType.includes("text/html")) continue;

      const html = await res.text();
      const imageUrl =
        extractMetaContent(html, "property", "og:image") ||
        extractMetaContent(html, "name", "twitter:image");

      if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
        const pageTitle =
          extractMetaContent(html, "property", "og:title") ||
          extractMetaContent(html, "name", "twitter:title") ||
          (igShortcodeMatch?.[1] ? `Instagram_${igShortcodeMatch[1]}` : `${platform} Fotoğraf`);
        return {
          ok: true,
          url: parsed.toString(),
          title: pageTitle.slice(0, 90),
          thumbnail: imageUrl,
          platform,
          isDirectFile: true,
          mediaKind: "image",
          directUrl: imageUrl
        };
      }
    } catch {
      // try next candidate
    }
  }

  return null;
}

async function inspectUrl(rawUrl: string): Promise<MediaInspectResult> {
  const parsed = validateHttpUrl(rawUrl);
  if (!parsed) {
    return { ok: false, url: rawUrl, error: "Geçerli bir http:// veya https:// bağlantısı girin." };
  }

  const platform = detectPlatform(parsed);

  const hostLower = parsed.hostname.replace(/^www\./i, "").toLowerCase();
  const isKnownImageCdn =
    hostLower === "pbs.twimg.com" ||
    hostLower === "i.pinimg.com" ||
    hostLower === "i.redd.it" ||
    hostLower === "i.imgur.com";

  if (looksLikeDirectFile(parsed) || isKnownImageCdn) {
    const ext = path.extname(parsed.pathname).toLowerCase();
    const isImg = isKnownImageCdn || [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(ext);
    const directUrl = isImg ? upgradeOriginalImageUrl(parsed.toString()) : parsed.toString();
    try {
      const res = await fetch(directUrl, { method: "HEAD", redirect: "follow" });
      const size = Number(res.headers.get("content-length") || 0) || undefined;
      const baseName = decodeURIComponent(path.basename(parsed.pathname)) || "dosya";
      return {
        ok: true,
        url: parsed.toString(),
        title: baseName,
        thumbnail: isImg ? directUrl : undefined,
        platform,
        isDirectFile: true,
        mediaKind: isImg ? "image" : "file",
        directUrl,
        fileSizeBytes: size
      };
    } catch {
      return {
        ok: true,
        url: parsed.toString(),
        title: decodeURIComponent(path.basename(parsed.pathname)) || "dosya",
        thumbnail: isImg ? directUrl : undefined,
        platform,
        isDirectFile: true,
        mediaKind: isImg ? "image" : "file",
        directUrl
      };
    }
  }

  // Fast-path for X/Twitter, Instagram photo posts & Reddit: 3-tier resilient resolver
  const fastHost = parsed.hostname.replace(/^www\./i, "").toLowerCase();
  const isIgReel =
    (fastHost === "instagram.com" || fastHost === "m.instagram.com") &&
    /\/(?:reel|reels|tv)\//i.test(parsed.pathname);
  if (
    fastHost === "x.com" ||
    fastHost === "twitter.com" ||
    fastHost === "mobile.x.com" ||
    fastHost === "mobile.twitter.com" ||
    ((fastHost === "instagram.com" || fastHost === "m.instagram.com") && !isIgReel) ||
    fastHost === "reddit.com" ||
    fastHost.endsWith(".reddit.com")
  ) {
    const fastResolved = await inspectSocialPhotoFallback(parsed, platform);
    if (fastResolved) return fastResolved;
  }

  const ytBin = await resolveBinaryAsync("yt-dlp");
  if (!ytBin) {
    const photoFallback = await inspectSocialPhotoFallback(parsed, platform);
    if (photoFallback) return photoFallback;
    return {
      ok: false,
      url: parsed.toString(),
      platform,
      error: "yt-dlp kurulu değil. Üstteki 'Kur' butonuyla kurabilirsin."
    };
  }

  const ytResult = await new Promise<MediaInspectResult>((resolve) => {
    const child = spawn(
      ytBin,
      ["--dump-single-json", "--no-playlist", "--no-warnings", "--skip-download", "--", parsed.toString()],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: UTF8_ENV }
    );

    const MAX_INSPECT_BUFFER = 8 * 1024 * 1024;
    let out = "";
    let errOut = "";
    child.stdout?.on("data", (c: Buffer) => {
      if (out.length < MAX_INSPECT_BUFFER) out += c.toString("utf8");
    });
    child.stderr?.on("data", (c: Buffer) => {
      if (errOut.length < 64 * 1024) errOut += c.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, url: parsed.toString(), platform, error: err.message || "yt-dlp başlatılamadı." });
    });

    const timer = setTimeout(() => {
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
      resolve({ ok: false, url: parsed.toString(), platform, error: "Bağlantı çözümleme zaman aşımına uğradı." });
    }, 25_000);

    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !out.trim()) {
        const cleanErr = errOut.trim().split(/\r?\n/).pop() || "Bağlantı çözümlenemedi.";
        resolve({ ok: false, url: parsed.toString(), platform, error: cleanErr.slice(0, 220) });
        return;
      }
      try {
        const meta = JSON.parse(out) as Record<string, unknown>;
        resolve({
          ok: true,
          url: parsed.toString(),
          title: typeof meta.title === "string" ? meta.title : "Medya",
          uploader:
            typeof meta.uploader === "string"
              ? meta.uploader
              : typeof meta.channel === "string"
                ? meta.channel
                : undefined,
          durationSec: typeof meta.duration === "number" ? Math.round(meta.duration) : undefined,
          thumbnail: typeof meta.thumbnail === "string" ? meta.thumbnail : undefined,
          platform: typeof meta.extractor_key === "string" ? meta.extractor_key : platform,
          isDirectFile: false,
          mediaKind: "video",
          fileSizeBytes:
            typeof meta.filesize_approx === "number"
              ? meta.filesize_approx
              : typeof meta.filesize === "number"
                ? meta.filesize
                : undefined
        });
      } catch {
        resolve({ ok: false, url: parsed.toString(), platform, error: "Meta veri okunamadı." });
      }
    });
  });

  if (ytResult.ok) return ytResult;

  // If yt-dlp found no video (e.g. Instagram photo post, Pinterest pin, web image), extract photo cleanly
  const photoFallback = await inspectSocialPhotoFallback(parsed, platform);
  if (photoFallback) return photoFallback;

  return ytResult;
}

function canonicalizeMediaUrl(parsed: URL): string {
  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "music.youtube.com" || host === "m.youtube.com" || host === "youtube.com") {
    const vid = parsed.searchParams.get("v");
    if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
      return `https://www.youtube.com/watch?v=${vid}`;
    }
    if (parsed.pathname.startsWith("/shorts/")) {
      const shortId = parsed.pathname.split("/")[2];
      if (shortId && /^[a-zA-Z0-9_-]{6,20}$/.test(shortId)) {
        return `https://www.youtube.com/watch?v=${shortId}`;
      }
    }
  }
  if (host === "youtu.be") {
    const id = parsed.pathname.replace(/^\/+/, "").split("/")[0];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return `https://www.youtube.com/watch?v=${id}`;
    }
  }
  if (host === "instagram.com" || host === "m.instagram.com" || host === "tiktok.com" || host === "m.tiktok.com") {
    const copy = new URL(parsed.toString());
    copy.search = "";
    return copy.toString();
  }
  return parsed.toString();
}

function buildYtDlpArgs(
  req: DownloadJobRequest,
  stagingDir: string,
  ffmpegPath: string | null,
  extra: string[] = []
): string[] {
  const outTemplate = path.join(stagingDir, "%(title).140B.%(ext)s");
  const args: string[] = [
    "--no-simulate",
    "--newline",
    "--progress",
    "--no-playlist",
    "--no-warnings",
    "--windows-filenames",
    "--retries",
    "5",
    "--fragment-retries",
    "5",
    "--socket-timeout",
    "20",
    "-o",
    outTemplate
  ];

  if (ffmpegPath) {
    args.push("--ffmpeg-location", path.dirname(ffmpegPath));
  }

  if (req.format === "mp3" || req.format === "m4a") {
    const kbps = req.quality === "320" || req.quality === "192" || req.quality === "128" ? req.quality : "192";
    args.push("-x", "--audio-format", req.format, "--audio-quality", `${kbps}K`);
  } else {
    const maxH = req.quality === "1080" || req.quality === "720" || req.quality === "480" ? req.quality : null;
    if (ffmpegPath) {
      const fmt = maxH
        ? `bestvideo[height<=${maxH}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${maxH}]+bestaudio/best[height<=${maxH}]/best`
        : `bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best`;
      args.push("-f", fmt, "--merge-output-format", "mp4");
    } else {
      const fmt = maxH ? `best[height<=${maxH}][ext=mp4]/best[height<=${maxH}]/best` : `best[ext=mp4]/best`;
      args.push("-f", fmt);
    }
    if (req.subtitles) {
      args.push("--write-subs", "--sub-langs", "tr,en");
    }
  }

  args.push(...extra, "--", req.url);
  return args;
}

/** Retry ladder: plain → (self-update) plain → resilient YouTube mobile/TV client → user's own browser sessions. */
const YTDLP_STRATEGIES: string[][] = [
  [],
  [],
  ["--extractor-args", "youtube:player_client=android_vr,tv,web"],
  ["--cookies-from-browser", "chrome"],
  ["--cookies-from-browser", "edge"],
  ["--cookies-from-browser", "firefox"]
];

const LOGIN_ISSUE_RE =
  /login required|log in|sign in|cookie|rate-limit|not available|private|age-restricted|confirm you.re not a bot|nsig|sabr|po token|403|requested format|unable to extract|player response/i;
let ytDlpUpdateTried = false;

/** Self-update the standalone yt-dlp binary (Instagram/TikTok extractors break often). */
async function updateYtDlp(binPath: string): Promise<void> {
  if (ytDlpUpdateTried) return;
  ytDlpUpdateTried = true;
  await new Promise<void>((resolve) => {
    execFile(binPath, ["-U"], { windowsHide: true, timeout: 90_000, env: UTF8_ENV }, () => resolve());
  });
  resetBinaryCache();
}

function uniqueDestPath(dir: string, fileName: string): string {
  const parsed = path.parse(fileName);
  let candidate = path.join(dir, fileName);
  let n = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${parsed.name} (${n})${parsed.ext}`);
    n += 1;
  }
  return candidate;
}

function moveFileCrossDrive(src: string, dest: string): void {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    fs.renameSync(src, dest);
  } catch {
    fs.copyFileSync(src, dest);
    fs.unlinkSync(src);
  }
}

async function startDownload(req: DownloadJobRequest): Promise<{ ok: boolean; error?: string }> {
  const parsed = validateHttpUrl(req.url);
  if (!parsed) {
    return { ok: false, error: "Geçersiz URL." };
  }

  const outDir = req.outputDir?.trim() || app.getPath("downloads");
  if (isUncPath(outDir)) {
    return { ok: false, error: "Ağ (UNC) klasörlerine doğrudan indirme engellendi." };
  }
  try {
    fs.mkdirSync(outDir, { recursive: true });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Hedef klasör oluşturulamadı." };
  }

  const entry: ActiveDownloadEntry = { canceled: false };
  activeJobs.set(req.id, entry);

  emitProgress({ id: req.id, status: "downloading", percent: 0 });

  if (req.format === "direct" || looksLikeDirectFile(parsed)) {
    const ac = new AbortController();
    entry.abort = ac;
    const rawBase = path.basename(parsed.pathname || "");
    let baseFromUrl = rawBase;
    try {
      baseFromUrl = decodeURIComponent(rawBase);
    } catch {
      baseFromUrl = rawBase;
    }
    const urlExt = path.extname(baseFromUrl).toLowerCase();
    const queryFmt = (parsed.searchParams.get("format") || parsed.searchParams.get("ext") || "").toLowerCase();
    const inferredExt =
      (hasRealExtension(baseFromUrl) ? urlExt : "") ||
      (queryFmt && /^[a-z0-9]{2,5}$/.test(queryFmt) ? `.${queryFmt}` : "");
    let rawName = req.title?.trim() || baseFromUrl || `dosya-${Date.now()}`;
    if (inferredExt && !hasRealExtension(rawName)) {
      rawName = `${rawName}${inferredExt}`;
    }
    const destPath = uniqueDestPath(outDir, sanitizeFileName(rawName));

    void downloadFileStream(
      parsed.toString(),
      destPath,
      (percent, speed, eta) => {
        if (!entry.canceled) {
          emitProgress({ id: req.id, status: "downloading", percent, speed, eta });
        }
      },
      ac.signal
    )
      .then(({ size, filePath }) => {
        activeJobs.delete(req.id);
        if (!entry.canceled) {
          emitProgress({
            id: req.id,
            status: "completed",
            percent: 100,
            filePath,
            fileSizeBytes: size
          });
        }
      })
      .catch((err) => {
        activeJobs.delete(req.id);
        if (entry.canceled) {
          emitProgress({ id: req.id, status: "canceled", percent: 0 });
        } else {
          emitProgress({
            id: req.id,
            status: "error",
            percent: 0,
            error: err instanceof Error ? err.message : "İndirme başarısız."
          });
        }
      });

    return { ok: true };
  }

  const [ytBin, ffBin] = await Promise.all([
    resolveBinaryAsync("yt-dlp"),
    resolveBinaryAsync("ffmpeg")
  ]);

  if (!ytBin) {
    activeJobs.delete(req.id);
    return { ok: false, error: "yt-dlp kurulu değil." };
  }

  const safeJobId = String(req.id || "").replace(/[^a-zA-Z0-9_-]/g, "") || `job-${Date.now()}`;
  const tmpRoot = path.join(getHubDir("downloader", true), "tmp");
  const stagingDir = path.join(tmpRoot, safeJobId);
  fs.mkdirSync(stagingDir, { recursive: true });

  let lastErr = "";

  const launch = (strategyIdx: number): void => {
  fs.mkdirSync(stagingDir, { recursive: true });
  const args = buildYtDlpArgs(
    { ...req, outputDir: outDir, url: canonicalizeMediaUrl(parsed) },
    stagingDir,
    ffBin,
    YTDLP_STRATEGIES[strategyIdx] ?? []
  );
  const child = spawn(ytBin, args, {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: UTF8_ENV
  });
  entry.process = child;
  lastErr = "";

  const handleChunk = (text: string) => {
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("[Merger]") || line.startsWith("[ExtractAudio]") || line.startsWith("[Fixup")) {
        emitProgress({ id: req.id, status: "processing", percent: 99 });
        continue;
      }

      const progMatch = line.match(
        /^\[download\]\s+([\d.]+)%(?:\s+of\s+~?\s*[\d.]+\S+)?(?:\s+at\s+(\S+))?(?:\s+ETA\s+(\S+))?/
      );
      if (progMatch?.[1]) {
        const pct = Math.max(0, Math.min(99, Math.round(Number.parseFloat(progMatch[1]))));
        emitProgress({
          id: req.id,
          status: "downloading",
          percent: pct,
          speed: progMatch[2] && progMatch[2] !== "Unknown" ? progMatch[2] : undefined,
          eta: progMatch[3] && progMatch[3] !== "Unknown" ? progMatch[3] : undefined
        });
      }
    }
  };

  child.stdout?.on("data", (chunk: Buffer) => handleChunk(chunk.toString("utf8")));
  child.stderr?.on("data", (chunk: Buffer) => {
    const s = chunk.toString("utf8").trim();
    if (s) lastErr = s.split(/\r?\n/).pop() || lastErr;
  });

  const cleanupStaging = () => {
    try {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  child.on("error", (err) => {
    activeJobs.delete(req.id);
    cleanupStaging();
    if (!entry.canceled) {
      emitProgress({
        id: req.id,
        status: "error",
        percent: 0,
        error: err.message || "yt-dlp süreci başlatılamadı."
      });
    }
  });

  child.on("exit", (code) => {
    if (entry.canceled) {
      activeJobs.delete(req.id);
      cleanupStaging();
      emitProgress({ id: req.id, status: "canceled", percent: 0 });
      return;
    }
    if (code === 0) {
      activeJobs.delete(req.id);
      try {
        // Read final files directly via native Windows Unicode fs API (zero stdout encoding issues!)
        const produced = fs
          .readdirSync(stagingDir, { withFileTypes: true })
          .filter((e) => e.isFile() && !e.name.endsWith(".part") && !e.name.endsWith(".ytdl"))
          .map((e) => {
            const full = path.join(stagingDir, e.name);
            return { name: e.name, full, size: fs.statSync(full).size };
          })
          .filter((f) => f.size > 0)
          .sort((a, b) => b.size - a.size);

        const primary = produced[0];
        if (!primary) {
          cleanupStaging();
          emitProgress({
            id: req.id,
            status: "error",
            percent: 0,
            error: "İndirme tamamlandı görünüyor ancak çıktı dosyası oluşturulamadı."
          });
          return;
        }

        const finalDest = uniqueDestPath(outDir, primary.name);
        moveFileCrossDrive(primary.full, finalDest);

        // Also move any subtitle sidecar files (.vtt / .srt) if subtitles were requested
        for (const extra of produced.slice(1)) {
          if (/\.(vtt|srt|ass)$/i.test(extra.name)) {
            moveFileCrossDrive(extra.full, uniqueDestPath(outDir, extra.name));
          }
        }

        cleanupStaging();
        emitProgress({
          id: req.id,
          status: "completed",
          percent: 100,
          filePath: finalDest,
          fileSizeBytes: primary.size
        });
      } catch (err) {
        cleanupStaging();
        emitProgress({
          id: req.id,
          status: "error",
          percent: 0,
          error: err instanceof Error ? err.message : "Dosya hedef klasöre taşınamadı."
        });
      }
    } else {
      cleanupStaging();
      const nextIdx = strategyIdx + 1;
      if (LOGIN_ISSUE_RE.test(lastErr) && nextIdx < YTDLP_STRATEGIES.length) {
        emitProgress({ id: req.id, status: "downloading", percent: 0 });
        void (async () => {
          if (nextIdx === 1) await updateYtDlp(ytBin);
          if (entry.canceled) {
            activeJobs.delete(req.id);
            return;
          }
          launch(nextIdx);
        })();
        return;
      }
      activeJobs.delete(req.id);
      const friendly = LOGIN_ISSUE_RE.test(lastErr)
        ? "Bu içerik giriş gerektiriyor. Chrome, Edge veya Firefox'ta Instagram/ilgili siteye giriş yap ve tekrar dene."
        : (lastErr || `İndirme hata kodu ile sonlandı (${code})`).slice(0, 220);
      emitProgress({
        id: req.id,
        status: "error",
        percent: 0,
        error: friendly
      });
    }
  });
  };

  launch(0);
  return { ok: true };
}

export function cancelDownload(id: string): boolean {
  const entry = activeJobs.get(id);
  if (!entry) return false;
  entry.canceled = true;
  if (entry.abort) {
    try {
      entry.abort.abort();
    } catch {
      // ignore
    }
  }
  if (entry.process) {
    const pid = entry.process.pid;
    try {
      if (process.platform === "win32" && typeof pid === "number" && pid > 0) {
        const killer = spawn("taskkill", ["/pid", String(pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore"
        });
        killer.on("error", () => undefined);
      } else {
        entry.process.kill("SIGTERM");
      }
    } catch {
      // ignore
    }
  }
  activeJobs.delete(id);
  emitProgress({ id, status: "canceled", percent: 0 });
  return true;
}

export function stopAllDownloads(): void {
  for (const id of Array.from(activeJobs.keys())) {
    cancelDownload(id);
  }
}

export function registerDownloaderIpc(getMainWindow: () => BrowserWindow | null): void {
  windowGetter = getMainWindow;

  ipcMain.handle("downloader:checkTools", () => getToolStatusSnapshot());
  ipcMain.handle("downloader:installTools", () => installTools());
  ipcMain.handle("downloader:inspect", (_event, url: string) => inspectUrl(url));
  ipcMain.handle("downloader:start", (_event, req: DownloadJobRequest) => startDownload(req));
  ipcMain.handle("downloader:cancel", (_event, id: string) => cancelDownload(id));
  ipcMain.handle("downloader:showInFolder", async (_event, filePath: string) => {
    if (!filePath || typeof filePath !== "string" || isUncPath(filePath)) return false;
    if (fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return true;
    }
    const dir = path.dirname(filePath);
    if (dir && fs.existsSync(dir)) {
      const err = await shell.openPath(dir);
      return err === "";
    }
    return false;
  });
}
