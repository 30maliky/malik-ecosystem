import { useId } from "react";
import { CheckIcon } from "../icons.js";

/* ===== Checkbox ===== */
export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  badge?: string;
  /** "card" wraps the checkbox in a full clickable preference row. */
  variant?: "default" | "card";
  disabled?: boolean;
}

export function Checkbox({
  checked,
  onChange,
  label,
  description,
  badge,
  variant = "default",
  disabled = false
}: CheckboxProps) {
  const id = useId();
  return (
    <label
      className={`ui-check ${variant === "card" ? "ui-check-card" : ""} ${checked ? "is-checked" : ""} ${disabled ? "is-disabled" : ""}`}
      htmlFor={id}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="ui-check-native"
      />
      <span className={`ui-check-box ${checked ? "is-checked" : ""}`} aria-hidden="true">
        {checked ? <CheckIcon size={11} /> : null}
      </span>
      <span className="ui-check-text">
        <span className="ui-check-label-row">
          <span className="ui-check-label">{label}</span>
          {badge && <span className="ui-option-badge">{badge}</span>}
        </span>
        {description && <span className="ui-check-desc">{description}</span>}
      </span>
    </label>
  );
}
