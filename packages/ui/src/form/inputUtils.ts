/* Pure helpers for Input / Textarea. */

export interface PasswordStrength {
  score: number;
  label: string;
  level: string;
}

export function getPasswordStrength(value: string): PasswordStrength {
  if (!value) return { score: 0, label: "", level: "" };
  let score = 0;
  if (value.length >= 6) score += 1;
  if (value.length >= 10) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/[0-9]/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 1;

  if (score <= 1) return { score: 1, label: "Zayıf", level: "weak" };
  if (score === 2) return { score: 2, label: "Orta", level: "fair" };
  if (score === 3) return { score: 3, label: "Güçlü", level: "good" };
  return { score: 4, label: "Çok Güçlü", level: "strong" };
}

/** CSS tone class for the character counter ("" | "is-warning" | "is-danger"). */
export function getCharCountTone(length: number, maxLength: number | undefined): string {
  const ratio = maxLength ? length / maxLength : 0;
  return ratio >= 1 ? "is-danger" : ratio >= 0.85 ? "is-warning" : "";
}
