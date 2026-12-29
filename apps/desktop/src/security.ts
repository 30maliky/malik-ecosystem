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

const WINDOWS_RESERVED_BASENAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/**
 * Returns true if the given filesystem path targets a UNC network share (`\\host\share` or `//host/share`).
 */
export function isUncPath(targetPath: string): boolean {
  if (typeof targetPath !== "string") return false;
  const trimmed = targetPath.trim();
  return trimmed.startsWith("\\\\") || trimmed.startsWith("//");
}

/**
 * Returns true if a hostname points to loopback, link-local, metadata, or RFC1918 private networks (SSRF guard).
 */
export function isPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = String(rawHost || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (host === "localhost" || host === "::1" || host === "::" || host === "0.0.0.0" || host.endsWith(".localhost")) {
    return true;
  }
  if (/^::ffff:/i.test(host)) {
    return isPrivateOrLoopbackHost(host.replace(/^::ffff:/i, ""));
  }
  if (/^(fe80|fc[0-9a-f]{2}|fd[0-9a-f]{2}):/i.test(host)) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const a = Number(ipv4[1]);
  const b = Number(ipv4[2]);
  if (a === 127 || a === 10 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

/**
 * Resolves an untrusted child file name strictly inside `baseDir`.
 * Returns `null` if the path attempts to escape `baseDir` (e.g. `../`, drive roots, null bytes, reserved device names).
 */
export function resolveSafeChildPath(baseDir: string, untrustedName: string): string | null {
  if (typeof untrustedName !== "string" || !untrustedName.trim() || untrustedName.includes("\0")) {
    return null;
  }
  const safeName = path.win32.basename(untrustedName);
  if (!safeName || safeName === "." || safeName === ".." || WINDOWS_RESERVED_BASENAMES.test(safeName)) {
    return null;
  }
  const normalizedBase = path.resolve(baseDir);
  const candidate = path.resolve(normalizedBase, safeName);
  const prefix = normalizedBase.endsWith(path.sep) ? normalizedBase : normalizedBase + path.sep;
  if (!candidate.startsWith(prefix)) {
    return null;
  }
  return candidate;
}
