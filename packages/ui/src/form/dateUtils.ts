import type { CSSProperties } from "react";

/* Pure date / popover-position helpers for DateInput and TimeInput. */

export const MONTHS_TR = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık"
];
export const WEEKDAYS_TR = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Parses "YYYY-MM-DD" into a zero-based month triple, or null when malformed. */
export function parseIsoDate(value: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
}

/** `m` is zero-based. */
export function toIsoDate(y: number, m: number, d: number): string {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`;
}

/** "YYYY-MM-DD" → "DD.MM.YYYY" ("" when malformed). */
export function formatDateTr(value: string): string {
  const parsed = parseIsoDate(value);
  return parsed ? `${pad2(parsed.d)}.${pad2(parsed.m + 1)}.${parsed.y}` : "";
}

export interface CalendarView {
  year: number;
  month: number;
}

/** Moves the visible calendar month by `delta` months (handles year rollover both ways). */
export function shiftCalendarView(view: CalendarView, delta: number): CalendarView {
  const total = view.year * 12 + view.month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

/** Monday-first calendar cells: leading `null`s for the offset, then days 1..N. */
export function buildCalendarCells(year: number, month: number): Array<number | null> {
  const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return [
    ...Array.from({ length: firstOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
  ];
}

/** ISO strings compare lexicographically, so plain string comparison is enough. */
export function isDateOutOfRange(iso: string, min?: string, max?: string): boolean {
  return Boolean((min && iso < min) || (max && iso > max));
}

export interface FixedPopoverPositionInput {
  rect: { top: number; bottom: number; left: number };
  popWidth: number;
  /** Opens upwards when there is less free space than this below the trigger (and more above). */
  minSpaceBelow: number;
  viewportWidth: number;
  viewportHeight: number;
}

/** Fixed-position style for the date / time popovers, flipping upward when space is short. */
export function computeFixedPopoverPosition(input: FixedPopoverPositionInput): {
  openUp: boolean;
  style: CSSProperties;
} {
  const { rect, popWidth, minSpaceBelow, viewportWidth, viewportHeight } = input;
  const up = viewportHeight - rect.bottom < minSpaceBelow && rect.top > viewportHeight - rect.bottom;
  const left = Math.max(8, Math.min(rect.left, viewportWidth - popWidth - 8));
  return {
    openUp: up,
    style: {
      position: "fixed",
      left: `${Math.round(left)}px`,
      width: `${popWidth}px`,
      zIndex: 260,
      ...(up
        ? { bottom: `${Math.round(viewportHeight - rect.top + 6)}px`, top: "auto" }
        : { top: `${Math.round(rect.bottom + 6)}px`, bottom: "auto" })
    }
  };
}
