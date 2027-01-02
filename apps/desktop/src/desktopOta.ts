import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { resolveSafeChildPath } from "./security";

const execFileAsync = promisify(execFile);

export const DEFAULT_DESKTOP_OTA_REGISTRY_URLS = [
  "https://raw.githubusercontent.com/30maliky/malik-ecosystem/ota-data/registry.json",
  "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem@ota-data/registry.json"
] as const;

export const DEFAULT_DESKTOP_OTA_MANIFEST_URL =
  "https://github.com/30maliky/malik-ecosystem/releases/download/ota-latest/ota-manifest.json";

export interface DesktopOtaManifest {
  version: string;
  url: string;
  checksum?: string;
  releasedAt?: string;
  notes?: string;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
}

function parseSemver(raw: string | null | undefined): ParsedSemver | null {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/^v/i, "")
    .split("-")[0]
    ?.split("+")[0]
    ?.trim();
  if (!cleaned) return null;

  const parts = cleaned.split(".");
  const major = Number.parseInt(parts[0] ?? "", 10);
  const minor = parts.length > 1 ? Number.parseInt(parts[1] ?? "", 10) : 0;
  const patch = parts.length > 2 ? Number.parseInt(parts[2] ?? "", 10) : 0;

  if (!Number.isFinite(major) || major < 0) return null;
  if (!Number.isFinite(minor) || minor < 0) return null;
  if (!Number.isFinite(patch) || patch < 0) return null;

  return { major, minor, patch };
}

/**
 * Compares two semver version strings (stripping leading "v" and legacy "-sha" suffixes)
 * and returns true only when `remoteVersion` is strictly newer than `currentVersion`.
 */
export function isNewerOtaVersion(
  remoteVersion: string | null | undefined,
  currentVersion: string | null | undefined
): boolean {
  const remote = parseSemver(remoteVersion);
  if (!remote) return false;

  const current = parseSemver(currentVersion);
  if (!current) return true;

  if (remote.major !== current.major) return remote.major > current.major;
  if (remote.minor !== current.minor) return remote.minor > current.minor;
  return remote.patch > current.patch;
}

export interface DesktopOtaState {
  activeVersion: string | null;
  activeDir: string | null;
  previousVersion: string | null;
  previousDir: string | null;
  failedVersions: string[];
  updatedAt: string;
}

function createEmptyOtaState(): DesktopOtaState {
  return {
    activeVersion: null,
    activeDir: null,
    previousVersion: null,
    previousDir: null,
    failedVersions: [],
    updatedAt: ""
  };
}

function isPathInsideDir(parentDir: string, candidatePath: string): boolean {
  const normalizedParent = path.resolve(parentDir);
  const normalizedCandidate = path.resolve(candidatePath);
  const rel = path.relative(normalizedParent, normalizedCandidate);
  return Boolean(rel) && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function hasValidIndexHtml(dirPath: string): boolean {
  try {
    const indexPath = path.join(dirPath, "index.html");
    return fs.existsSync(indexPath) && fs.statSync(indexPath).isFile();
  } catch {
    return false;
  }
}

export function hasDesktopRuntimeBundle(dirPath: string): boolean {
  try {
    const appMainPath = path.join(dirPath, "desktop-dist", "appMain.js");
    const preloadPath = path.join(dirPath, "desktop-dist", "preload.js");
    return (
      fs.existsSync(appMainPath) &&
      fs.statSync(appMainPath).isFile() &&
      fs.existsSync(preloadPath) &&
      fs.statSync(preloadPath).isFile()
    );
  } catch {
    return false;
  }
}

function getBootPendingPath(otaRootDir: string): string {
  return path.join(path.resolve(otaRootDir), "boot-pending.json");
}

export function markDesktopBootPending(otaRootDir: string, version: string): void {
  try {
    const target = getBootPendingPath(otaRootDir);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(
      target,
      JSON.stringify({ version, ts: Date.now() }),
      "utf8"
    );
  } catch {
    // ignore boot marker errors
  }
}

export function clearDesktopBootPending(otaRootDir: string): void {
  try {
    const target = getBootPendingPath(otaRootDir);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  } catch {
    // ignore cleanup errors
  }
}

export function resolveActiveDesktopRuntime(
  otaRootDir: string,
  builtinDesktopDistDir: string,
  builtinWebDistDir: string,
  builtinVersion?: string
): {
  dir: string;
  sharedDir: string | null;
  version: string | null;
  source: "ota" | "builtin";
} {
  const root = path.resolve(otaRootDir);
  const builtinDesktop = path.resolve(builtinDesktopDistDir);
  let state = readOtaState(root);

  // Crash-loop guard: if the previous launch tried to boot this OTA main-process
  // version and never cleared boot-pending.json, roll back automatically.
  try {
    const pendingPath = getBootPendingPath(root);
    if (fs.existsSync(pendingPath)) {
      const pending = JSON.parse(fs.readFileSync(pendingPath, "utf8")) as { version?: string };
      clearDesktopBootPending(root);
      if (pending.version && pending.version === state.activeVersion) {
        rollbackDesktopOta(root, builtinWebDistDir);
        state = readOtaState(root);
      }
    }
  } catch {
    clearDesktopBootPending(root);
  }

  const isNewerThanBuiltin =
    !builtinVersion || !state.activeVersion || isNewerOtaVersion(state.activeVersion, builtinVersion);

  if (
    state.activeVersion &&
    state.activeDir &&
    isNewerThanBuiltin &&
    !state.failedVersions.includes(state.activeVersion) &&
    isPathInsideDir(root, state.activeDir) &&
    hasDesktopRuntimeBundle(state.activeDir)
  ) {
    const desktopDir = path.resolve(state.activeDir, "desktop-dist");
    const candidateShared = path.join(desktopDir, "shared");
    const hasShared =
      fs.existsSync(path.join(candidateShared, "dist", "index.js")) ||
      fs.existsSync(path.join(candidateShared, "index.js"));
    return {
      dir: desktopDir,
      sharedDir: hasShared ? candidateShared : null,
      version: state.activeVersion,
      source: "ota"
    };
  }

  return {
    dir: builtinDesktop,
    sharedDir: null,
    version: null,
    source: "builtin"
  };
}

/**
 * Sanitizes an OTA version string to strictly `[a-zA-Z0-9._-]`,
 * stripping traversal sequences (`..`), leading dots, and disallowed characters.
 */
export function sanitizeOtaVersion(version: string): string {
  const cleaned = String(version ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .replace(/\.{2,}/g, "")
    .replace(/^\.+/, "")
    .slice(0, 128);

  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "";
  }
  return cleaned;
}

/**
 * Streaming SHA-256 verification using `crypto.timingSafeEqual` (case-insensitive hex).
 */
export async function verifySha256(filePath: string, expectedHex: string): Promise<boolean> {
  const normalizedExpected = String(expectedHex ?? "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalizedExpected)) {
    return false;
  }

  return new Promise<boolean>((resolve) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);

    stream.on("data", (chunk) => {
      hash.update(chunk);
    });

    stream.on("error", () => {
      resolve(false);
    });

    stream.on("end", () => {
      try {
        const actualBuf = hash.digest();
        const expectedBuf = Buffer.from(normalizedExpected, "hex");
        if (actualBuf.length !== expectedBuf.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(actualBuf, expectedBuf));
      } catch {
        resolve(false);
      }
    });
  });
}

export function readOtaState(otaRootDir: string): DesktopOtaState {
  const statePath = path.join(path.resolve(otaRootDir), "state.json");
  try {
    if (!fs.existsSync(statePath)) {
      return createEmptyOtaState();
    }
    const raw = JSON.parse(fs.readFileSync(statePath, "utf8")) as Partial<DesktopOtaState>;
    return {
      activeVersion: typeof raw.activeVersion === "string" && raw.activeVersion ? raw.activeVersion : null,
      activeDir: typeof raw.activeDir === "string" && raw.activeDir ? raw.activeDir : null,
      previousVersion:
        typeof raw.previousVersion === "string" && raw.previousVersion ? raw.previousVersion : null,
      previousDir: typeof raw.previousDir === "string" && raw.previousDir ? raw.previousDir : null,
      failedVersions: Array.isArray(raw.failedVersions)
        ? raw.failedVersions.filter((item): item is string => typeof item === "string" && Boolean(item))
        : [],
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : ""
    };
  } catch {
    return createEmptyOtaState();
  }
}

export function writeOtaState(otaRootDir: string, state: DesktopOtaState): void {
  const root = path.resolve(otaRootDir);
  fs.mkdirSync(root, { recursive: true });
  const statePath = path.join(root, "state.json");
  const tmpName = `state.json.tmp.${process.pid}.${crypto.randomBytes(6).toString("hex")}`;
  const tmpPath = path.join(root, tmpName);
  const serialized = JSON.stringify(state, null, 2) + "\n";

  fs.writeFileSync(tmpPath, serialized, "utf8");
  fs.renameSync(tmpPath, statePath);
}

export function resolveActiveWebDistDir(
  otaRootDir: string,
  builtinDistDir: string,
  builtinVersion?: string
): { dir: string; version: string | null; source: "ota" | "builtin" } {
  const root = path.resolve(otaRootDir);
  const builtin = path.resolve(builtinDistDir);
  const state = readOtaState(root);

  const isNewerThanBuiltin =
    !builtinVersion || !state.activeVersion || isNewerOtaVersion(state.activeVersion, builtinVersion);

  if (
    state.activeVersion &&
    state.activeDir &&
    isNewerThanBuiltin &&
    !state.failedVersions.includes(state.activeVersion) &&
    isPathInsideDir(root, state.activeDir) &&
    hasValidIndexHtml(state.activeDir)
  ) {
    return {
      dir: path.resolve(state.activeDir),
      version: state.activeVersion,
      source: "ota"
    };
  }

  return {
    dir: builtin,
    version: null,
    source: "builtin"
  };
}

export function rollbackDesktopOta(
  otaRootDir: string,
  builtinDistDir: string
): { rolledBack: boolean; activeDir: string; activeVersion: string | null } {
  const root = path.resolve(otaRootDir);
  const builtin = path.resolve(builtinDistDir);
  const state = readOtaState(root);

  if (!state.activeVersion && !state.activeDir) {
    return {
      rolledBack: false,
      activeDir: builtin,
      activeVersion: null
    };
  }

  const failedVersions = [...state.failedVersions];
  if (state.activeVersion && !failedVersions.includes(state.activeVersion)) {
    failedVersions.push(state.activeVersion);
  }

  const canUsePrevious =
    Boolean(state.previousVersion) &&
    Boolean(state.previousDir) &&
    !failedVersions.includes(state.previousVersion!) &&
    isPathInsideDir(root, state.previousDir!) &&
    hasValidIndexHtml(state.previousDir!);

  if (canUsePrevious && state.previousDir && state.previousVersion) {
    const resolvedPrevious = path.resolve(state.previousDir);
    const nextState: DesktopOtaState = {
      activeVersion: state.previousVersion,
      activeDir: resolvedPrevious,
      previousVersion: null,
      previousDir: null,
      failedVersions,
      updatedAt: new Date().toISOString()
    };
    writeOtaState(root, nextState);
    return {
      rolledBack: true,
      activeDir: resolvedPrevious,
      activeVersion: state.previousVersion
    };
  }

  const nextState: DesktopOtaState = {
    activeVersion: null,
    activeDir: null,
    previousVersion: null,
    previousDir: null,
    failedVersions,
    updatedAt: new Date().toISOString()
  };
  writeOtaState(root, nextState);
  return {
    rolledBack: true,
    activeDir: builtin,
    activeVersion: null
  };
}

export function pruneOldOtaBundles(otaRootDir: string, keepVersions: Set<string>): void {
  const bundlesDir = path.join(path.resolve(otaRootDir), "bundles");
  if (!fs.existsSync(bundlesDir)) return;

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(bundlesDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (keepVersions.has(entry.name)) continue;
    const candidate = resolveSafeChildPath(bundlesDir, entry.name);
    if (!candidate) continue;
    try {
      fs.rmSync(candidate, { recursive: true, force: true });
    } catch {
      // Ignore locked or already removed entries
    }
  }
}

interface RawOtaEntry {
  version?: unknown;
  url?: unknown;
  sha256?: unknown;
  checksum?: unknown;
  releasedAt?: unknown;
  notes?: unknown;
}

interface RawOtaRegistry {
  ota?: RawOtaEntry | null;
}

function parseOtaEntry(entry: RawOtaEntry | null | undefined): DesktopOtaManifest | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }
  if (
    typeof entry.version !== "string" ||
    !entry.version.trim() ||
    typeof entry.url !== "string" ||
    !entry.url.trim().startsWith("https://")
  ) {
    return null;
  }

  const sha256 = typeof entry.sha256 === "string" && entry.sha256.trim() ? entry.sha256.trim() : undefined;
  const checksum =
    sha256 ??
    (typeof entry.checksum === "string" && entry.checksum.trim() ? entry.checksum.trim() : undefined);

  return {
    version: entry.version.trim(),
    url: entry.url.trim(),
    checksum,
    releasedAt: typeof entry.releasedAt === "string" ? entry.releasedAt : undefined,
    notes: typeof entry.notes === "string" ? entry.notes : undefined
  };
}

function parseDesktopOtaPayload(data: unknown): DesktopOtaManifest | null {
  if (!data || typeof data !== "object") {
    return null;
  }
  const asRegistry = data as RawOtaRegistry;
  if (asRegistry.ota && typeof asRegistry.ota === "object") {
    return parseOtaEntry(asRegistry.ota);
  }
  return parseOtaEntry(data as RawOtaEntry);
}

async function fetchManifestFromUrl(
  manifestUrl: string,
  timeoutMs: number
): Promise<DesktopOtaManifest | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const parsed = new URL(manifestUrl);
    if (parsed.protocol !== "https:") {
      return null;
    }
    parsed.searchParams.set("t", String(Date.now()));

    const response = await fetch(parsed.toString(), {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache"
      }
    });

    if (!response.ok) {
      return null;
    }

    const data: unknown = await response.json();
    return parseDesktopOtaPayload(data);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDesktopOtaManifest(
  manifestUrl?: string,
  timeoutMs = 15_000
): Promise<DesktopOtaManifest | null> {
  if (manifestUrl) {
    return fetchManifestFromUrl(manifestUrl, timeoutMs);
  }

  const candidates: string[] = [
    ...DEFAULT_DESKTOP_OTA_REGISTRY_URLS,
    DEFAULT_DESKTOP_OTA_MANIFEST_URL
  ];

  for (const url of candidates) {
    const manifest = await fetchManifestFromUrl(url, timeoutMs);
    if (manifest) {
      return manifest;
    }
  }

  return null;
}

const ALLOWED_OTA_HOSTS = new Set([
  "raw.githubusercontent.com",
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "cdn.jsdelivr.net"
]);
const ALLOWED_OTA_REPO_PATHS: Record<string, RegExp> = {
  "raw.githubusercontent.com": /^\/30maliky\/malik-ecosystem\//i,
  "github.com": /^\/30maliky\/malik-ecosystem\//i,
  "cdn.jsdelivr.net": /^\/gh\/30maliky\/malik-ecosystem(@[^/]+)?\//i
};
const MAX_OTA_BYTES = 100 * 1024 * 1024; // 100 MiB safety cap
const OTA_DOWNLOAD_TIMEOUT_MS = 120_000;
const TAR_MAX_BUFFER_BYTES = 16 * 1024 * 1024;

function isAllowedOtaSourceUrl(parsed: URL): boolean {
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_OTA_HOSTS.has(host)) return false;
  const pathRule = ALLOWED_OTA_REPO_PATHS[host];
  if (pathRule && !pathRule.test(parsed.pathname)) {
    return false;
  }
  return true;
}

function isSafeArchiveEntryPath(rawEntry: string): boolean {
  const entry = rawEntry.replace(/\r$/, "").trim();
  if (!entry) return true;
  if (entry.startsWith("/") || entry.startsWith("\\")) return false;
  if (/^[a-zA-Z]:/.test(entry)) return false;
  const parts = entry.split(/[\\/]+/);
  return !parts.some((p) => p === "..");
}

function assertNoSymlinksOrEscapes(rootDir: string, currentDir: string = rootDir): void {
  const resolvedRoot = fs.realpathSync(rootDir);
  for (const item of fs.readdirSync(currentDir)) {
    const full = path.join(currentDir, item);
    const lstat = fs.lstatSync(full);
    if (lstat.isSymbolicLink()) {
      throw new Error(`Güvensiz OTA arşivi: sembolik bağ tespit edildi (${item}).`);
    }
    const real = fs.realpathSync(full);
    if (real !== resolvedRoot && !real.startsWith(resolvedRoot + path.sep)) {
      throw new Error(`Güvensiz OTA arşivi: hedef klasör dışına taşma (${item}).`);
    }
    if (lstat.isDirectory()) {
      assertNoSymlinksOrEscapes(rootDir, full);
    }
  }
}

async function extractZipArchive(zipPath: string, destinationDir: string): Promise<void> {
  // Pre-validate archive entries against Zip Slip before extracting
  const listRes =
    process.platform === "win32"
      ? await execFileAsync("tar.exe", ["-tf", zipPath], { windowsHide: true, maxBuffer: TAR_MAX_BUFFER_BYTES })
      : await execFileAsync("unzip", ["-Z1", zipPath], { maxBuffer: TAR_MAX_BUFFER_BYTES });
  const entries = (listRes.stdout || "").split("\n");
  for (const entry of entries) {
    if (!isSafeArchiveEntryPath(entry)) {
      throw new Error(`Güvensiz OTA arşiv girdisi engellendi: ${entry.trim()}`);
    }
  }

  if (process.platform === "win32") {
    await execFileAsync("tar.exe", ["-xf", zipPath, "-C", destinationDir], {
      windowsHide: true
    });
  } else {
    await execFileAsync("unzip", ["-qo", zipPath, "-d", destinationDir]);
  }

  assertNoSymlinksOrEscapes(destinationDir);
}

async function downloadFileStreaming(
  url: string,
  destPath: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OTA_DOWNLOAD_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, { redirect: "follow", signal: controller.signal });
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
  if (!response.ok || !response.body) {
    clearTimeout(timeout);
    throw new Error(`OTA indirilemedi (HTTP ${response.status}).`);
  }
  if (response.url) {
    try {
      const finalUrl = new URL(response.url);
      if (finalUrl.protocol !== "https:" || !ALLOWED_OTA_HOSTS.has(finalUrl.hostname.toLowerCase())) {
        clearTimeout(timeout);
        throw new Error(`Güvenilmeyen OTA yönlendirmesi reddedildi: ${finalUrl.hostname}`);
      }
    } catch (err) {
      clearTimeout(timeout);
      throw err instanceof Error ? err : new Error("Geçersiz OTA yönlendirme adresi.");
    }
  }

  const contentLengthHeader = response.headers.get("content-length");
  const totalBytes = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;
  if (totalBytes > MAX_OTA_BYTES) {
    clearTimeout(timeout);
    throw new Error("OTA paketi izin verilen maksimum boyutu (100 MB) aşıyor.");
  }
  let downloadedBytes = 0;
  let lastReportedPercent = -1;

  const reader = response.body.getReader();
  const writer = fs.createWriteStream(destPath);

  const writeChunk = (chunk: Uint8Array): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      const ok = writer.write(chunk, (err) => {
        if (err) reject(err);
      });
      if (ok) {
        resolve();
      } else {
        const onDrain = () => {
          writer.off("error", onError);
          resolve();
        };
        const onError = (err: Error) => {
          writer.off("drain", onDrain);
          reject(err);
        };
        writer.once("drain", onDrain);
        writer.once("error", onError);
      }
    });

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        downloadedBytes += value.byteLength;
        if (downloadedBytes > MAX_OTA_BYTES) {
          throw new Error("OTA paketi izin verilen maksimum boyutu (100 MB) aşıyor.");
        }
        await writeChunk(value);
        if (onProgress && totalBytes > 0) {
          const percent = Math.min(100, Math.round((downloadedBytes / totalBytes) * 100));
          if (percent !== lastReportedPercent) {
            lastReportedPercent = percent;
            onProgress(percent);
          }
        }
      }
    }

    await new Promise<void>((resolve, reject) => {
      writer.end((err?: Error | null) => {
        if (err) reject(err);
        else resolve();
      });
    });
  } catch (err) {
    writer.destroy();
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function downloadAndStageDesktopOta(
  otaRootDir: string,
  manifest: DesktopOtaManifest,
  onProgress?: (percent: number) => void
): Promise<{ ok: boolean; dir?: string; version?: string; error?: string }> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(manifest.url);
  } catch {
    return { ok: false, error: "Geçersiz OTA paket adresi." };
  }

  if (parsedUrl.protocol !== "https:") {
    return { ok: false, error: "OTA paketi yalnızca HTTPS üzerinden indirilebilir." };
  }

  if (!ALLOWED_OTA_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
    return { ok: false, error: `Güvenilmeyen OTA sunucusu reddedildi: ${parsedUrl.hostname}` };
  }

  if (!isAllowedOtaSourceUrl(parsedUrl)) {
    return { ok: false, error: `Güvenilmeyen OTA deposu/yolu reddedildi: ${parsedUrl.pathname}` };
  }

  const normalizedChecksum = typeof manifest.checksum === "string" ? manifest.checksum.trim() : "";
  if (!/^[a-fA-F0-9]{64}$/.test(normalizedChecksum)) {
    return { ok: false, error: "OTA paketi için geçerli SHA-256 doğrulama kodu zorunludur." };
  }

  const safeVer = sanitizeOtaVersion(manifest.version);
  if (!safeVer) {
    return { ok: false, error: "Geçersiz OTA sürüm adı." };
  }

  const root = path.resolve(otaRootDir);
  const tmpDir = path.join(root, "tmp");
  const bundlesDir = path.join(root, "bundles");
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(bundlesDir, { recursive: true });

  const zipPath = resolveSafeChildPath(tmpDir, `${safeVer}.zip`);
  const stagingDir = resolveSafeChildPath(tmpDir, `stage-${safeVer}-${Date.now()}`);
  const targetBundleDir = resolveSafeChildPath(bundlesDir, safeVer);

  if (!zipPath || !stagingDir || !targetBundleDir) {
    return { ok: false, error: "OTA hedef yolu doğrulanamadı." };
  }

  try {
    await downloadFileStreaming(parsedUrl.toString(), zipPath, onProgress);

    const checksumOk = await verifySha256(zipPath, normalizedChecksum);
    if (!checksumOk) {
      fs.rmSync(zipPath, { force: true });
      return { ok: false, error: "SHA-256 doğrulaması başarısız." };
    }

    fs.mkdirSync(stagingDir, { recursive: true });
    await extractZipArchive(zipPath, stagingDir);

    if (!hasValidIndexHtml(stagingDir)) {
      return { ok: false, error: "OTA paketi geçerli bir index.html içermiyor." };
    }

    if (fs.existsSync(targetBundleDir)) {
      fs.rmSync(targetBundleDir, { recursive: true, force: true });
    }
    fs.renameSync(stagingDir, targetBundleDir);

    const prevState = readOtaState(root);
    const keepPrevious =
      prevState.activeVersion &&
      prevState.activeVersion !== safeVer &&
      prevState.activeDir &&
      isPathInsideDir(root, prevState.activeDir);

    const nextState: DesktopOtaState = {
      activeVersion: safeVer,
      activeDir: targetBundleDir,
      previousVersion: keepPrevious
        ? prevState.activeVersion
        : prevState.previousVersion !== safeVer
          ? prevState.previousVersion
          : null,
      previousDir: keepPrevious
        ? prevState.activeDir
        : prevState.previousVersion !== safeVer
          ? prevState.previousDir
          : null,
      failedVersions: prevState.failedVersions.filter((v) => v !== safeVer),
      updatedAt: new Date().toISOString()
    };

    writeOtaState(root, nextState);

    const keepVersions = new Set<string>([safeVer]);
    if (nextState.previousVersion) {
      keepVersions.add(nextState.previousVersion);
    }
    pruneOldOtaBundles(root, keepVersions);

    return { ok: true, dir: targetBundleDir, version: safeVer };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "OTA paketi uygulanamadı."
    };
  } finally {
    try {
      if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });
    } catch {
      // ignore cleanup error
    }
    try {
      if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}
