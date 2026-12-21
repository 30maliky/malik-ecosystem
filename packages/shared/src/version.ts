export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
}

/**
 * Strips leading "v" and any legacy build/commit suffix (e.g. "0.1.0-b9b2107" -> "0.1.0").
 */
export function normalizeVersionString(raw: string | null | undefined): string {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/^v/i, "")
    .split("-")[0]
    ?.split("+")[0]
    ?.trim();
  return cleaned || "1.0.0";
}

export function parseSemver(raw: string | null | undefined): ParsedVersion {
  const norm = normalizeVersionString(raw);
  const [rawMajor, rawMinor, rawPatch] = norm.split(".").map((p) => Number.parseInt(p, 10));
  return {
    major: typeof rawMajor === "number" && Number.isFinite(rawMajor) && rawMajor >= 0 ? rawMajor : 1,
    minor: typeof rawMinor === "number" && Number.isFinite(rawMinor) && rawMinor >= 0 ? rawMinor : 0,
    patch: typeof rawPatch === "number" && Number.isFinite(rawPatch) && rawPatch >= 0 ? rawPatch : 0
  };
}

/**
 * Compares two semver strings. Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string | null | undefined, b: string | null | undefined): -1 | 0 | 1 {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  return 0;
}

/**
 * Increments version using Malik Ecosystem's 10-step rollover rule:
 * 1.0.0 -> 1.0.1 -> ... -> 1.0.9 -> 1.1.0.
 */
export function incrementEcosystemVersion(current: string | null | undefined): string {
  const p = parseSemver(current);
  if (p.patch >= 9) {
    return `${p.major}.${p.minor + 1}.0`;
  }
  return `${p.major}.${p.minor}.${p.patch + 1}`;
}

/**
 * Formats a clean user-facing version label without commit hashes (e.g. "v1.0.0").
 */
export function formatDisplayVersion(raw: string | null | undefined): string {
  const p = parseSemver(raw);
  return `v${p.major}.${p.minor}.${p.patch}`;
}
