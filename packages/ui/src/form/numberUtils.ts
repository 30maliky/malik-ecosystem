/* Pure numeric helpers for NumberInput / RangeSlider. */

/** Clamps to [min, max] after rounding float noise to 4 decimals. */
export function clampNumber(next: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number(next.toFixed(4))));
}

/** Fill percentage (0–100) of a slider; 0 when the range is empty. */
export function sliderPercent(value: number, min: number, max: number): number {
  return max > min ? ((value - min) / (max - min)) * 100 : 0;
}
