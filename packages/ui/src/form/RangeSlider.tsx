import type { CSSProperties } from "react";
import { sliderPercent } from "./numberUtils.js";

/* ===== Range Slider ===== */
export interface RangeSliderProps {
  id?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function RangeSlider({
  id,
  value,
  min = 0,
  max = 100,
  step = 1,
  unit = "",
  disabled = false,
  onChange
}: RangeSliderProps) {
  const percent = sliderPercent(value, min, max);

  return (
    <div className="ui-slider-wrap">
      <div className="ui-slider-top">
        <span className="ui-slider-bound">
          {min}
          {unit}
        </span>
        <span className="ui-slider-value">
          {value}
          {unit}
        </span>
        <span className="ui-slider-bound">
          {max}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        className="ui-slider"
        style={{ "--slider-pct": `${percent}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
