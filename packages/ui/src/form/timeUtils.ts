import { pad2 } from "./dateUtils.js";

/* Pure helpers for TimeInput. */

export const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
export const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));

/** Parses a strict 24h "HH:MM" string. */
export function parseTime(value: string): { h: string; m: string } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? { h: match[1]!, m: match[2]! } : null;
}

/** Keeps up to 4 digits and inserts the colon after the hour ("1230" → "12:30"). */
export function formatTypedTime(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

export function formatClockTime(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export type TimeDraftCommit =
  | { action: "emit"; value: string }
  | { action: "reset-draft" }
  | { action: "none" };

/** Decides what blur / Enter does with the typed draft relative to the committed value. */
export function resolveTimeDraft(draft: string, value: string): TimeDraftCommit {
  if (parseTime(draft)) {
    return draft !== value ? { action: "emit", value: draft } : { action: "none" };
  }
  if (draft.trim() === "") {
    return value !== "" ? { action: "emit", value: "" } : { action: "none" };
  }
  return { action: "reset-draft" };
}
