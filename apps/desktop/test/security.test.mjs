import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { sanitizeHubId, resolveSafeChildPath } = require("../dist/security.js");

test("sanitizeHubId normalizes valid identifiers and strips traversal characters", () => {
  assert.equal(sanitizeHubId("  Fizik_101-Lab "), "fizik_101-lab");
  assert.equal(sanitizeHubId("../../etc/passwd"), "etcpasswd");
  assert.equal(sanitizeHubId("..\\..\\windows\\system32"), "windowssystem32");
  assert.equal(sanitizeHubId("   "), "default");
  assert.equal(sanitizeHubId("///..."), "default");
});

test("resolveSafeChildPath keeps valid filenames inside baseDir", () => {
  const baseDir = path.resolve("C:\\MalikEcosystem\\hubs\\fizik\\animations");
  const resolved = resolveSafeChildPath(baseDir, "ch10-torque.html");
  assert.equal(resolved, path.join(baseDir, "ch10-torque.html"));
});

test("resolveSafeChildPath blocks empty, whitespace, null-byte, and traversal attempts", () => {
  const baseDir = path.resolve("C:\\MalikEcosystem\\hubs\\fizik\\animations");
  assert.equal(resolveSafeChildPath(baseDir, ""), null);
  assert.equal(resolveSafeChildPath(baseDir, "   "), null);
  assert.equal(resolveSafeChildPath(baseDir, "evil.html\0.png"), null);

  // Traversal inputs are strictly confined to basename inside baseDir (never escaping baseDir)
  const fromTraversal = resolveSafeChildPath(baseDir, "../../secret.txt");
  assert.ok(fromTraversal === null || fromTraversal.startsWith(baseDir + path.sep));
  assert.equal(fromTraversal, path.join(baseDir, "secret.txt"));

  assert.equal(resolveSafeChildPath(baseDir, ".."), null);
  assert.equal(resolveSafeChildPath(baseDir, "."), null);
});
