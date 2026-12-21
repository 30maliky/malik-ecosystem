import path from "node:path";

/**
 * Sanitizes a Hub identifier to lowercase alphanumeric + hyphens/underscores,
 * preventing directory traversal or invalid filesystem names.
 */
export function sanitizeHubId(raw: string): string {
  const clean = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return clean || "default";
}

/**
 * Resolves an untrusted child file name strictly inside `baseDir`.
 * Returns `null` if the path attempts to escape `baseDir` (e.g. `../`, drive roots, null bytes).
 */
export function resolveSafeChildPath(baseDir: string, untrustedName: string): string | null {
  if (typeof untrustedName !== "string" || !untrustedName.trim() || untrustedName.includes("\0")) {
    return null;
  }
  const safeName = path.win32.basename(untrustedName);
  if (!safeName || safeName === "." || safeName === "..") {
    return null;
  }
  const normalizedBase = path.resolve(baseDir);
  const candidate = path.resolve(normalizedBase, safeName);
  if (!candidate.startsWith(normalizedBase + path.sep)) {
    return null;
  }
  return candidate;
}
