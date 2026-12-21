/* Pure helpers for TagInput. */

export type TagCommitResult =
  | { action: "ignore" }
  | { action: "clear-draft" }
  | { action: "add"; tags: string[] };

/** Trims the draft and strips trailing commas. */
export function normalizeTag(raw: string): string {
  return raw.trim().replace(/,+$/, "");
}

/**
 * Decides what committing a draft does:
 * - "ignore": empty draft or the tag limit is reached (draft stays untouched)
 * - "clear-draft": case-insensitive duplicate (draft is cleared, tags unchanged)
 * - "add": returns the new tag list (draft is cleared)
 */
export function resolveTagCommit(tags: string[], raw: string, maxTags: number): TagCommitResult {
  const clean = normalizeTag(raw);
  if (!clean) return { action: "ignore" };
  if (tags.length >= maxTags) return { action: "ignore" };
  if (tags.some((t) => t.toLowerCase() === clean.toLowerCase())) return { action: "clear-draft" };
  return { action: "add", tags: [...tags, clean] };
}
