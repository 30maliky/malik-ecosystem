import type { ReactNode } from "react";
import { CheckIcon } from "../icons.js";

/* ===== Checkbox Group (Multi-select Card Grid matching RadioGroup) ===== */
export interface CheckboxOption {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
  disabled?: boolean;
}

export interface CheckboxGroupProps {
  name: string;
  values: string[];
  options: CheckboxOption[];
  onChange: (values: string[]) => void;
}

export function CheckboxGroup({ name, values, options, onChange }: CheckboxGroupProps) {
  function toggle(val: string) {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  }

  return (
    <div className="ui-radio-group" role="group" aria-label={name}>
      {options.map((opt) => {
        const checked = values.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            role="checkbox"
            aria-checked={checked}
            disabled={opt.disabled}
            className={`ui-radio-card ${checked ? "is-selected" : ""}`}
            onClick={() => toggle(opt.value)}
          >
            <div className="ui-radio-head">
              {opt.icon ? (
                <span className={`ui-pref-icon ${checked ? "is-selected" : ""}`} aria-hidden="true">
                  {opt.icon}
                </span>
              ) : (
                <span className={`ui-check-box ${checked ? "is-checked" : ""}`} aria-hidden="true">
                  {checked ? <CheckIcon size={11} /> : null}
                </span>
              )}
              <span className="ui-check-text">
                <span className="ui-check-label-row">
                  <span className="ui-check-label">{opt.label}</span>
                  {opt.badge && <span className="ui-option-badge">{opt.badge}</span>}
                </span>
                {opt.description && <span className="ui-check-desc">{opt.description}</span>}
              </span>
              {opt.icon && (
                <span className={`ui-check-box ui-radio-dot-end ${checked ? "is-checked" : ""}`} aria-hidden="true">
                  {checked ? <CheckIcon size={11} /> : null}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
