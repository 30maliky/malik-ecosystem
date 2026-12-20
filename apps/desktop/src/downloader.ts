import fs from "node:fs";
import path from "node:path";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { app, ipcMain, shell, type BrowserWindow } from "electron";
import type {
  DownloaderToolStatus,
  DownloadJobRequest,
  DownloadProgressEvent,
  MediaInspectResult
} from "@malik/shared";
import { getHubDir } from "./database";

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

async function downloadFileStream(
  url: string,
  destPath: string,
  onProgress?: (pct: number, speed?: string, eta?: string) => void,
  signal?: AbortSignal
): Promise<number> {
  const res = await fetch(url, { redirect: "follow", signal });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} (${res.statusText || "İndirme başarısız"})`);
  }
  const totalBytes = Number(res.headers.get("content-length") || 0);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tempPath = `${destPath}.part`;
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
    fs.renameSync(tempPath, destPath);
    return downloaded;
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

async function inspectUrl(rawUrl: string): Promise<MediaInspectResult> {
  const parsed = validateHttpUrl(rawUrl);
  if (!parsed) {
    return { ok: false, url: rawUrl, error: "Geçerli bir http:// veya https:// bağlantısı girin." };
  }

  const platform = detectPlatform(parsed);

  if (looksLikeDirectFile(parsed)) {
    try {
      const res = await fetch(parsed.toString(), { method: "HEAD", redirect: "follow" });
      const size = Number(res.headers.get("content-length") || 0) || undefined;
      const baseName = decodeURIComponent(path.basename(parsed.pathname)) || "dosya";
      return {
        ok: true,
        url: parsed.toString(),
        title: baseName,
        platform,
        isDirectFile: true,
        fileSizeBytes: size
      };
    } catch {
      return {
        ok: true,
        url: parsed.toString(),
        title: decodeURIComponent(path.basename(parsed.pathname)) || "dosya",
        platform,
        isDirectFile: true
      };
    }
  }

  const ytBin = await resolveBinaryAsync("yt-dlp");
  if (!ytBin) {
    return {
      ok: false,
      url: parsed.toString(),
      platform,
      error: "yt-dlp kurulu değil. Üstteki 'Tek Tıkla Kur' butonuyla kurabilirsin."
    };
  }

  return new Promise<MediaInspectResult>((resolve) => {
    const child = spawn(
      ytBin,
      ["--dump-single-json", "--no-playlist", "--no-warnings", "--skip-download", parsed.toString()],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: UTF8_ENV }
    );

    let out = "";
    let errOut = "";
    child.stdout?.on("data", (c: Buffer) => {
      out += c.toString("utf8");
    });
    child.stderr?.on("data", (c: Buffer) => {
      errOut += c.toString("utf8");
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

  args.push(...extra, req.url);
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

  const outDir = req.outputDir?.trim() || path.join(app.getPath("downloads"), "MalikEcosystem");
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
    const inferredExt = urlExt || (queryFmt && /^[a-z0-9]{2,5}$/.test(queryFmt) ? `.${queryFmt}` : "");
    let rawName = req.title?.trim() || baseFromUrl || `dosya-${Date.now()}`;
    if (inferredExt && !path.extname(rawName)) {
      rawName = `${rawName}${inferredExt}`;
    }
    const destPath = path.join(outDir, sanitizeFileName(rawName));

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
      .then((size) => {
        activeJobs.delete(req.id);
        if (!entry.canceled) {
          emitProgress({
            id: req.id,
            status: "completed",
            percent: 100,
            filePath: destPath,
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
      if (progMatch && progMatch[1]) {
        const pct = Math.max(0, Math.min(99, Math.round(parseFloat(progMatch[1]))));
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

  child.on("exit", (code) => {
    activeJobs.delete(req.id);
    if (entry.canceled) {
      cleanupStaging();
      emitProgress({ id: req.id, status: "canceled", percent: 0 });
      return;
    }
    if (code === 0) {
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
          if (entry.canceled) return;
          launch(nextIdx);
        })();
        return;
      }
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
    try {
      entry.process.kill("SIGTERM");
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
    if (!filePath || typeof filePath !== "string") return false;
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
