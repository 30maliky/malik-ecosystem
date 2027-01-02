import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_DESKTOP_OTA_REGISTRY_URLS,
  DEFAULT_DESKTOP_OTA_MANIFEST_URL,
  sanitizeOtaVersion,
  isNewerOtaVersion,
  verifySha256,
  readOtaState,
  writeOtaState,
  resolveActiveWebDistDir,
  resolveActiveDesktopRuntime,
  markDesktopBootPending,
  clearDesktopBootPending,
  hasDesktopRuntimeBundle,
  rollbackDesktopOta,
  pruneOldOtaBundles,
  fetchDesktopOtaManifest,
  downloadAndStageDesktopOta
} = require("../dist/desktopOta.js");

test("downloadAndStageDesktopOta rejects untrusted hosts and missing SHA-256 checksums", async () => {
  const tmpDir = makeTempDir("malik-ota-guard-");
  try {
    const badHost = await downloadAndStageDesktopOta(tmpDir, {
      version: "1.2.3",
      url: "https://evil.example.com/ota.zip",
      checksum: "a".repeat(64)
    });
    assert.equal(badHost.ok, false);
    assert.match(badHost.error || "", /Güvenilmeyen OTA sunucusu/);

    const badRepo = await downloadAndStageDesktopOta(tmpDir, {
      version: "1.2.3",
      url: "https://raw.githubusercontent.com/attacker/evil-repo/main/ota.zip",
      checksum: "a".repeat(64)
    });
    assert.equal(badRepo.ok, false);
    assert.match(badRepo.error || "", /Güvenilmeyen OTA deposu/);

    const missingSha = await downloadAndStageDesktopOta(tmpDir, {
      version: "1.2.3",
      url: "https://raw.githubusercontent.com/30maliky/malik-ecosystem/ota-data/ota/malik-ota-1.2.3.zip"
    });
    assert.equal(missingSha.ok, false);
    assert.match(missingSha.error || "", /SHA-256/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createBundle(otaRoot, version, withIndex = true) {
  const dir = path.join(otaRoot, "bundles", version);
  fs.mkdirSync(dir, { recursive: true });
  if (withIndex) {
    fs.writeFileSync(path.join(dir, "index.html"), `<html><body>${version}</body></html>`, "utf8");
  }
  return dir;
}

test("sanitizeOtaVersion keeps valid characters and prevents path traversal", () => {
  assert.equal(sanitizeOtaVersion("0.1.0-a1b2c3d"), "0.1.0-a1b2c3d");
  assert.equal(sanitizeOtaVersion("  v1.2.3_beta.4  "), "v1.2.3_beta.4");
  assert.equal(sanitizeOtaVersion("../../etc/passwd"), "etcpasswd");
  assert.equal(sanitizeOtaVersion("..\\..\\0.1.0-abc"), "0.1.0-abc");
  assert.equal(sanitizeOtaVersion(".."), "");
  assert.equal(sanitizeOtaVersion("."), "");
  assert.equal(sanitizeOtaVersion("///"), "");
  assert.equal(sanitizeOtaVersion(""), "");
});

test("verifySha256 validates matching and mismatching hashes case-insensitively", async () => {
  const tmpDir = makeTempDir("malik-ota-sha-");
  try {
    const filePath = path.join(tmpDir, "bundle.zip");
    const content = Buffer.from("malik-desktop-ota-payload-12345");
    fs.writeFileSync(filePath, content);

    const expectedHex = crypto.createHash("sha256").update(content).digest("hex");
    assert.equal(await verifySha256(filePath, expectedHex), true);
    assert.equal(await verifySha256(filePath, expectedHex.toUpperCase()), true);

    const wrongHex = "0".repeat(64);
    assert.equal(await verifySha256(filePath, wrongHex), false);
    assert.equal(await verifySha256(filePath, "not-a-valid-hex"), false);
    assert.equal(await verifySha256(path.join(tmpDir, "missing.zip"), expectedHex), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("resolveActiveWebDistDir returns builtin, valid ota, or falls back on missing index.html / escape", () => {
  const tmpDir = makeTempDir("malik-ota-resolve-");
  try {
    const otaRoot = path.join(tmpDir, "ota");
    const builtinDir = path.join(tmpDir, "web-dist");
    fs.mkdirSync(builtinDir, { recursive: true });
    fs.writeFileSync(path.join(builtinDir, "index.html"), "<html>builtin</html>", "utf8");

    // 1. No state -> builtin
    const initial = resolveActiveWebDistDir(otaRoot, builtinDir);
    assert.deepEqual(initial, { dir: path.resolve(builtinDir), version: null, source: "builtin" });

    // 2. Valid OTA bundle -> ota
    const v1Dir = createBundle(otaRoot, "0.1.0-1111111", true);
    writeOtaState(otaRoot, {
      activeVersion: "0.1.0-1111111",
      activeDir: v1Dir,
      previousVersion: null,
      previousDir: null,
      failedVersions: [],
      updatedAt: new Date().toISOString()
    });
    const resolvedOta = resolveActiveWebDistDir(otaRoot, builtinDir);
    assert.deepEqual(resolvedOta, {
      dir: path.resolve(v1Dir),
      version: "0.1.0-1111111",
      source: "ota"
    });

    // 3. Missing index.html -> builtin fallback
    const brokenDir = createBundle(otaRoot, "0.1.0-2222222", false);
    writeOtaState(otaRoot, {
      activeVersion: "0.1.0-2222222",
      activeDir: brokenDir,
      previousVersion: null,
      previousDir: null,
      failedVersions: [],
      updatedAt: new Date().toISOString()
    });
    const fallbackBroken = resolveActiveWebDistDir(otaRoot, builtinDir);
    assert.deepEqual(fallbackBroken, { dir: path.resolve(builtinDir), version: null, source: "builtin" });

    // 4. activeDir outside otaRootDir -> builtin fallback
    writeOtaState(otaRoot, {
      activeVersion: "0.1.0-evil",
      activeDir: builtinDir,
      previousVersion: null,
      previousDir: null,
      failedVersions: [],
      updatedAt: new Date().toISOString()
    });
    const fallbackEscape = resolveActiveWebDistDir(otaRoot, builtinDir);
    assert.deepEqual(fallbackEscape, { dir: path.resolve(builtinDir), version: null, source: "builtin" });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("rollbackDesktopOta falls back to previous bundle first, then builtin, recording failedVersions", () => {
  const tmpDir = makeTempDir("malik-ota-rollback-");
  try {
    const otaRoot = path.join(tmpDir, "ota");
    const builtinDir = path.join(tmpDir, "web-dist");
    fs.mkdirSync(builtinDir, { recursive: true });

    const v1Dir = createBundle(otaRoot, "0.1.0-v1", true);
    const v2Dir = createBundle(otaRoot, "0.1.0-v2", true);

    writeOtaState(otaRoot, {
      activeVersion: "0.1.0-v2",
      activeDir: v2Dir,
      previousVersion: "0.1.0-v1",
      previousDir: v1Dir,
      failedVersions: [],
      updatedAt: new Date().toISOString()
    });

    // First rollback: v2 -> v1
    const firstRb = rollbackDesktopOta(otaRoot, builtinDir);
    assert.deepEqual(firstRb, {
      rolledBack: true,
      activeDir: path.resolve(v1Dir),
      activeVersion: "0.1.0-v1"
    });
    const stateAfterFirst = readOtaState(otaRoot);
    assert.deepEqual(stateAfterFirst.failedVersions, ["0.1.0-v2"]);
    assert.equal(stateAfterFirst.activeVersion, "0.1.0-v1");
    assert.equal(stateAfterFirst.previousVersion, null);

    // Second rollback: v1 -> builtin
    const secondRb = rollbackDesktopOta(otaRoot, builtinDir);
    assert.deepEqual(secondRb, {
      rolledBack: true,
      activeDir: path.resolve(builtinDir),
      activeVersion: null
    });
    const stateAfterSecond = readOtaState(otaRoot);
    assert.deepEqual(stateAfterSecond.failedVersions, ["0.1.0-v2", "0.1.0-v1"]);
    assert.equal(stateAfterSecond.activeVersion, null);

    // Third rollback when already on builtin: no-op
    const thirdRb = rollbackDesktopOta(otaRoot, builtinDir);
    assert.deepEqual(thirdRb, {
      rolledBack: false,
      activeDir: path.resolve(builtinDir),
      activeVersion: null
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("pruneOldOtaBundles deletes old bundle directories while keeping active and previous versions", () => {
  const tmpDir = makeTempDir("malik-ota-prune-");
  try {
    const otaRoot = path.join(tmpDir, "ota");
    const v1Dir = createBundle(otaRoot, "0.1.0-v1", true);
    const v2Dir = createBundle(otaRoot, "0.1.0-v2", true);
    const v3Dir = createBundle(otaRoot, "0.1.0-v3", true);

    pruneOldOtaBundles(otaRoot, new Set(["0.1.0-v2", "0.1.0-v3"]));

    assert.equal(fs.existsSync(v1Dir), false);
    assert.equal(fs.existsSync(v2Dir), true);
    assert.equal(fs.existsSync(v3Dir), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("isNewerOtaVersion compares clean semver and legacy commit-suffixed versions", () => {
  assert.equal(isNewerOtaVersion("1.0.1", "1.0.0"), true);
  assert.equal(isNewerOtaVersion("1.1.0", "1.0.9"), true);
  assert.equal(isNewerOtaVersion("1.0.10", "1.0.9"), true);
  assert.equal(isNewerOtaVersion("2.0.0", "1.9.9"), true);
  assert.equal(isNewerOtaVersion("v1.0.2", "1.0.1"), true);
  assert.equal(isNewerOtaVersion("1.0.0", "0.1.0-b9b2107"), true);

  assert.equal(isNewerOtaVersion("1.0.0", "1.0.0"), false);
  assert.equal(isNewerOtaVersion("v1.0.0", "1.0.0"), false);
  assert.equal(isNewerOtaVersion("1.0.0", "1.0.1"), false);
  assert.equal(isNewerOtaVersion("1.0.9", "1.1.0"), false);
  assert.equal(isNewerOtaVersion("", "1.0.0"), false);
  assert.equal(isNewerOtaVersion(null, "1.0.0"), false);
  assert.equal(isNewerOtaVersion("1.0.0", ""), true);
  assert.equal(isNewerOtaVersion("1.0.0", null), true);
});

test("fetchDesktopOtaManifest reads registry.json first and falls back to legacy ota-manifest.json", async () => {
  assert.equal(DEFAULT_DESKTOP_OTA_REGISTRY_URLS.length, 2);
  assert.ok(DEFAULT_DESKTOP_OTA_REGISTRY_URLS[0].includes("/ota-data/registry.json"));
  assert.ok(DEFAULT_DESKTOP_OTA_REGISTRY_URLS[1].includes("@ota-data/registry.json"));

  const originalFetch = globalThis.fetch;
  try {
    // 1. Primary registry.json succeeds -> maps ota.sha256 to checksum
    const requestedUrls = [];
    globalThis.fetch = async (url) => {
      requestedUrls.push(String(url));
      return {
        ok: true,
        json: async () => ({
          latestVersion: "1.0.3",
          ota: {
            version: "1.0.3",
            url: "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem@ota-data/ota/malik-ota-1.0.3.zip",
            sha256: "a".repeat(64),
            releasedAt: "2026-04-01T10:00:00.000Z",
            notes: "Registry OTA"
          }
        })
      };
    };

    const fromRegistry = await fetchDesktopOtaManifest();
    assert.deepEqual(fromRegistry, {
      version: "1.0.3",
      url: "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem@ota-data/ota/malik-ota-1.0.3.zip",
      checksum: "a".repeat(64),
      releasedAt: "2026-04-01T10:00:00.000Z",
      notes: "Registry OTA"
    });
    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].startsWith(DEFAULT_DESKTOP_OTA_REGISTRY_URLS[0]));

    // 2. Both registry URLs fail -> falls back to legacy ota-manifest.json
    const fallbackUrls = [];
    globalThis.fetch = async (url) => {
      const s = String(url);
      fallbackUrls.push(s);
      if (s.startsWith(DEFAULT_DESKTOP_OTA_MANIFEST_URL)) {
        return {
          ok: true,
          json: async () => ({
            version: "0.1.0-abc1234",
            url: "https://github.com/30maliky/malik-ecosystem/releases/download/ota-latest/malik-ota-bundle-abc1234.zip",
            checksum: "b".repeat(64),
            releasedAt: "2026-03-01T10:00:00.000Z",
            notes: "Legacy OTA"
          })
        };
      }
      return { ok: false, status: 503 };
    };

    const fromLegacy = await fetchDesktopOtaManifest();
    assert.deepEqual(fromLegacy, {
      version: "0.1.0-abc1234",
      url: "https://github.com/30maliky/malik-ecosystem/releases/download/ota-latest/malik-ota-bundle-abc1234.zip",
      checksum: "b".repeat(64),
      releasedAt: "2026-03-01T10:00:00.000Z",
      notes: "Legacy OTA"
    });
    assert.equal(fallbackUrls.length, 3);
    assert.ok(fallbackUrls[0].startsWith(DEFAULT_DESKTOP_OTA_REGISTRY_URLS[0]));
    assert.ok(fallbackUrls[1].startsWith(DEFAULT_DESKTOP_OTA_REGISTRY_URLS[1]));
    assert.ok(fallbackUrls[2].startsWith(DEFAULT_DESKTOP_OTA_MANIFEST_URL));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("resolveActiveDesktopRuntime loads OTA desktop-dist and auto-rolls back on crash loop", () => {
  const tmpDir = makeTempDir("malik-ota-desktop-rt-");
  try {
    const otaRoot = path.join(tmpDir, "ota");
    const builtinDesktop = path.join(tmpDir, "builtin-desktop");
    const builtinWeb = path.join(tmpDir, "builtin-web");
    fs.mkdirSync(builtinDesktop, { recursive: true });
    fs.mkdirSync(builtinWeb, { recursive: true });
    fs.writeFileSync(path.join(builtinWeb, "index.html"), "<html>builtin</html>", "utf8");

    // 1. Web-only OTA bundle (no desktop-dist) -> stays on builtin desktop runtime
    const v1Dir = createBundle(otaRoot, "1.0.1", true);
    writeOtaState(otaRoot, {
      activeVersion: "1.0.1",
      activeDir: v1Dir,
      previousVersion: null,
      previousDir: null,
      failedVersions: [],
      updatedAt: new Date().toISOString()
    });
    assert.equal(hasDesktopRuntimeBundle(v1Dir), false);
    const webOnlyRes = resolveActiveDesktopRuntime(otaRoot, builtinDesktop, builtinWeb, "1.0.0");
    assert.equal(webOnlyRes.source, "builtin");

    // 2. Full-stack OTA bundle (desktop-dist/appMain.js + preload.js + shared) -> loads from OTA
    const v2Dir = createBundle(otaRoot, "1.0.4", true);
    fs.mkdirSync(path.join(v2Dir, "desktop-dist", "shared", "dist"), { recursive: true });
    fs.writeFileSync(path.join(v2Dir, "desktop-dist", "appMain.js"), "module.exports = {};", "utf8");
    fs.writeFileSync(path.join(v2Dir, "desktop-dist", "preload.js"), "module.exports = {};", "utf8");
    fs.writeFileSync(path.join(v2Dir, "desktop-dist", "shared", "dist", "index.js"), "module.exports = {};", "utf8");
    writeOtaState(otaRoot, {
      activeVersion: "1.0.4",
      activeDir: v2Dir,
      previousVersion: "1.0.1",
      previousDir: v1Dir,
      failedVersions: [],
      updatedAt: new Date().toISOString()
    });
    assert.equal(hasDesktopRuntimeBundle(v2Dir), true);
    const fullStackRes = resolveActiveDesktopRuntime(otaRoot, builtinDesktop, builtinWeb, "1.0.0");
    assert.equal(fullStackRes.source, "ota");
    assert.equal(fullStackRes.version, "1.0.4");
    assert.equal(fullStackRes.dir, path.resolve(v2Dir, "desktop-dist"));
    assert.equal(fullStackRes.sharedDir, path.resolve(v2Dir, "desktop-dist", "shared"));

    // 3. Simulated crash-loop (boot-pending.json left behind for 1.0.4) -> auto-rolls back to builtin/previous
    markDesktopBootPending(otaRoot, "1.0.4");
    const afterCrash = resolveActiveDesktopRuntime(otaRoot, builtinDesktop, builtinWeb, "1.0.0");
    assert.equal(afterCrash.source, "builtin");
    const stateAfterCrash = readOtaState(otaRoot);
    assert.ok(stateAfterCrash.failedVersions.includes("1.0.4"));
    clearDesktopBootPending(otaRoot);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
