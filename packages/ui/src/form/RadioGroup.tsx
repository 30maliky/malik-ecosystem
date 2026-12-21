import type { ReactNode } from "react";

/* ===== Radio Group ===== */
export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
}

export interface RadioGroupProps {
  name: string;
  value: string;
  options: RadioOption[];
  onChange: (value: string) => void;
}

export function RadioGroup({ name, value, options, onChange }: RadioGroupProps) {
  return (
    <div className="ui-radio-group" role="radiogroup" aria-label={name}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`ui-radio-card ${selected ? "is-selected" : ""}`}
            onClick={() => onChange(opt.value)}
          >
            <div className="ui-radio-head">
              {opt.icon ? (
                <span className={`ui-pref-icon ${selected ? "is-selected" : ""}`} aria-hidden="true">
                  {opt.icon}
                </span>
              ) : (
                <span className={`ui-radio-dot ${selected ? "is-selected" : ""}`} aria-hidden="true" />
              )}
              <span className="ui-check-text">
                <span className="ui-check-label-row">
                  <span className="ui-check-label">{opt.label}</span>
                  {opt.badge && <span className="ui-option-badge">{opt.badge}</span>}
                </span>
                {opt.description && <span className="ui-check-desc">{opt.description}</span>}
              </span>
              {opt.icon && (
                <span className={`ui-radio-dot ui-radio-dot-end ${selected ? "is-selected" : ""}`} aria-hidden="true" />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
