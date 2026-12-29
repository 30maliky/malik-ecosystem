import type { CSSProperties } from "react";

/* Pure (React-independent) helpers shared by Select / MultiSelect. */

export interface SelectOption {
  value: string;
  label: string;
  badge?: string;
  description?: string;
  disabled?: boolean;
}

/** Turkish-aware case-insensitive filter over label, badge and description. Empty query returns the same array. */
export function filterSelectOptions(options: SelectOption[], query: string): SelectOption[] {
  const q = query.trim().toLocaleLowerCase("tr-TR");
  if (!q) return options;
  return options.filter(
    (opt) =>
      opt.label.toLocaleLowerCase("tr-TR").includes(q) ||
      (opt.badge && opt.badge.toLocaleLowerCase("tr-TR").includes(q)) ||
      (opt.description && opt.description.toLocaleLowerCase("tr-TR").includes(q))
  );
}

/** Wrapping keyboard navigation: moves `delta` steps (±1) inside a list of `length` items. */
export function stepHighlightIndex(current: number, delta: 1 | -1, length: number): number {
  if (length === 0) return 0;
  return (current + delta + length) % length;
}

/** Index of the currently selected, enabled option (or 0 when there is none). */
export function findInitialHighlightIndex(options: SelectOption[], value: string): number {
  const activeIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
  return activeIdx >= 0 ? activeIdx : 0;
}

export interface TriggerRect {
  top: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
}

export interface SelectPopoverLayoutInput {
  rect: TriggerRect;
  /** visualViewport width (falls back to innerWidth). */
  viewportWidth: number;
  /** visualViewport height (falls back to innerHeight). */
  viewportHeight: number;
  /** window.innerHeight (used for bottom-anchored popovers). */
  windowInnerHeight: number;
  /** Computed font size of the trigger (copied onto the backdrop spotlight clone). */
  triggerFontSize: string;
}

export interface SelectPopoverLayout {
  openUp: boolean;
  triggerStyle: CSSProperties;
  popoverStyle: CSSProperties;
}

/** Computes fixed-position styles for the spotlight trigger clone and the portal popover. */
export function computeSelectPopoverLayout(input: SelectPopoverLayoutInput): SelectPopoverLayout {
  const { rect, viewportWidth: vpW, viewportHeight: vpH, windowInnerHeight, triggerFontSize } = input;

  const triggerStyle: CSSProperties = {
    position: "fixed",
    top: Math.round(rect.top),
    left: Math.round(rect.left),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    fontSize: triggerFontSize,
    zIndex: 258
  };

  const spaceBelow = vpH - rect.bottom - 14;
  const spaceAbove = rect.top - 14;
  const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
  const maxViewportW = Math.max(180, vpW - 16);
  const minPanelW =
    vpW <= 640 ? Math.min(maxViewportW, Math.max(rect.width, 220)) : Math.max(rect.width, 250);
  const width = Math.min(maxViewportW, minPanelW);
  const maxLeft = Math.max(8, vpW - width - 8);
  const left = Math.min(Math.max(8, rect.left), maxLeft);
  const maxPanelH = vpW <= 640 ? 300 : 380;
  const availH = Math.max(160, Math.min(maxPanelH, openUp ? spaceAbove : spaceBelow));

  const popoverStyle: CSSProperties = openUp
    ? {
        position: "fixed",
        left: Math.round(left),
        bottom: Math.round(windowInnerHeight - rect.top + 6),
        top: "auto",
        width: Math.round(width),
        maxHeight: `${Math.round(availH)}px`,
        zIndex: 260
      }
    : {
        position: "fixed",
        left: Math.round(left),
        top: Math.round(rect.bottom + 6),
        bottom: "auto",
        width: Math.round(width),
        maxHeight: `${Math.round(availH)}px`,
        zIndex: 260
      };

  return { openUp, triggerStyle, popoverStyle };
}
