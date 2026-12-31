import { clampNumber } from "./numberUtils.js";

/* ===== Number Input with Stepper (- / +) ===== */
export interface NumberInputProps {
  id?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function NumberInput({
  id,
  value,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  suffix,
  hasError = false,
  disabled = false,
  onChange
}: NumberInputProps) {
  function clamp(next: number) {
    return clampNumber(next, min, max);
  }

  return (
    <div className={`ui-number-wrap ${hasError ? "has-error" : ""} ${disabled ? "is-disabled" : ""}`}>
      <button
        type="button"
        className="ui-number-btn"
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - step))}
        aria-label="Azalt"
      >
        −
      </button>

      <input
        id={id}
        type="number"
        className="ui-number-input"
        value={value}
        min={Number.isFinite(min) ? min : undefined}
        max={Number.isFinite(max) ? max : undefined}
        step={step}
        disabled={disabled}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (!Number.isNaN(parsed)) {
            onChange(clamp(parsed));
          }
        }}
      />

      {suffix && <span className="ui-input-addon">{suffix}</span>}

      <button
        type="button"
        className="ui-number-btn"
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + step))}
        aria-label="Artır"
      >
        +
      </button>
    </div>
  );
}
