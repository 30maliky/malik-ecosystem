/**
 * Single source of truth for Malik Ecosystem account authorization.
 * Enforces fail-closed personal access on the client (paired with `firestore.rules` on the server),
 * while allowing zero-code expansion via `VITE_ALLOWED_EMAILS` (comma-separated) if ever needed.
 */

export const ECOSYSTEM_OWNER_EMAILS = ["30maliky@gmail.com"] as const;

export function normalizeEmail(email: string | null | undefined): string {
  return String(email ?? "").trim().toLowerCase();
}

export function getAuthorizedEmails(extraCsv?: string | null): string[] {
  const set = new Set<string>(ECOSYSTEM_OWNER_EMAILS.map((e) => normalizeEmail(e)));
  if (typeof extraCsv === "string" && extraCsv.trim()) {
    for (const part of extraCsv.split(",")) {
      const cleaned = normalizeEmail(part);
      if (cleaned && cleaned.includes("@")) {
        set.add(cleaned);
      }
    }
  }
  return Array.from(set);
}

export function isAuthorizedEcosystemEmail(
  email: string | null | undefined,
  extraCsv?: string | null
): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes("@")) return false;
  return getAuthorizedEmails(extraCsv).includes(normalized);
}
