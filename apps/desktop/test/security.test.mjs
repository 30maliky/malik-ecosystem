import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { sanitizeHubId, resolveSafeChildPath } = require("../dist/security.js");

test("sanitizeHubId normalizes valid identifiers and strips traversal characters", () => {
  assert.equal(sanitizeHubId("  Farsca_Studio-Lab "), "farsca_studio-lab");
  assert.equal(sanitizeHubId("../../etc/passwd"), "etcpasswd");
  assert.equal(sanitizeHubId("..\\..\\windows\\system32"), "windowssystem32");
  assert.equal(sanitizeHubId("   "), "default");
  assert.equal(sanitizeHubId("///..."), "default");
});

test("sanitizeHubId handles nullish, non-string, empty, and non-ASCII inputs", () => {
  assert.equal(sanitizeHubId(""), "default");
  assert.equal(sanitizeHubId(null), "default");
  assert.equal(sanitizeHubId(undefined), "default");
  assert.equal(sanitizeHubId(42), "42");
  assert.equal(sanitizeHubId("Farsça-ŞĞÜÖÇİ_1"), "farsa-i_1");
  assert.equal(sanitizeHubId("only_valid-09"), "only_valid-09");
});

test("resolveSafeChildPath keeps valid filenames inside baseDir", () => {
  const baseDir = path.resolve("C:\\MalikEcosystem\\hubs\\farsca\\assets");
  const resolved = resolveSafeChildPath(baseDir, "lesson-01.html");
  assert.equal(resolved, path.join(baseDir, "lesson-01.html"));

  // Trailing separator on baseDir is normalized cleanly
  const withTrailingSep = resolveSafeChildPath(`${baseDir}${path.sep}`, ".gitignore");
  assert.equal(withTrailingSep, path.join(baseDir, ".gitignore"));
});

test("resolveSafeChildPath blocks empty, non-string, null-byte, slash-only, and traversal attempts", () => {
  const baseDir = path.resolve("C:\\MalikEcosystem\\hubs\\farsca\\assets");
  assert.equal(resolveSafeChildPath(baseDir, ""), null);
  assert.equal(resolveSafeChildPath(baseDir, "   "), null);
  assert.equal(resolveSafeChildPath(baseDir, null), null);
  assert.equal(resolveSafeChildPath(baseDir, undefined), null);
  assert.equal(resolveSafeChildPath(baseDir, 123), null);
  assert.equal(resolveSafeChildPath(baseDir, "\0"), null);
  assert.equal(resolveSafeChildPath(baseDir, "evil.html\0.png"), null);

  // Slash-only inputs resolve to baseDir itself and must be rejected
  assert.equal(resolveSafeChildPath(baseDir, "/"), null);
  assert.equal(resolveSafeChildPath(baseDir, "\\"), null);
  assert.equal(resolveSafeChildPath(baseDir, "///"), null);

  // Traversal and drive-rooted inputs are strictly confined to basename inside baseDir
  const fromTraversal = resolveSafeChildPath(baseDir, "../../secret.txt");
  assert.ok(fromTraversal === null || fromTraversal.startsWith(baseDir + path.sep));
  assert.equal(fromTraversal, path.join(baseDir, "secret.txt"));

  const fromWinTraversal = resolveSafeChildPath(baseDir, "..\\..\\secret.txt");
  assert.equal(fromWinTraversal, path.join(baseDir, "secret.txt"));

  const fromDrivePath = resolveSafeChildPath(baseDir, "C:\\Windows\\System32\\cmd.exe");
  assert.equal(fromDrivePath, path.join(baseDir, "cmd.exe"));

  assert.equal(resolveSafeChildPath(baseDir, ".."), null);
  assert.equal(resolveSafeChildPath(baseDir, "."), null);
});
