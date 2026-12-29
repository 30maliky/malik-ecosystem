import { useId, type ReactNode } from "react";

/* ===== Switch (Toggle) ===== */
export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
  disabled?: boolean;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  icon,
  badge,
  disabled = false
}: SwitchProps) {
  const labelId = useId();
  return (
    <div className={`ui-switch-row ${disabled ? "is-disabled" : ""}`}>
      <div className="ui-switch-left">
        {icon && (
          <span className="ui-pref-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <div className="ui-check-text">
          <span className="ui-check-label-row">
            <span id={labelId} className="ui-check-label">{label}</span>
            {badge && <span className="ui-option-badge">{badge}</span>}
          </span>
          {description && <span className="ui-check-desc">{description}</span>}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        disabled={disabled}
        className={`ui-switch ${checked ? "is-checked" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="ui-switch-thumb" />
      </button>
    </div>
  );
}
