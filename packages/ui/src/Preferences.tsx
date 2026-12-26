import type { ReactNode } from "react";

/* ===== Universal SettingsRow (for SettingsList) ===== */
export interface SettingsRowProps {
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
  control: ReactNode;
  disabled?: boolean;
}

/**
 * Generic preference row designed to sit inside <SettingsList>, pairing an icon,
 * label, description, and optional badge on the left with any control on the right.
 */
export function SettingsRow({
  label,
  description,
  icon,
  badge,
  control,
  disabled = false
}: SettingsRowProps) {
  return (
    <div className={`ui-settings-row ${disabled ? "is-disabled" : ""}`}>
      <div className="ui-switch-left">
        {icon && (
          <span className="ui-pref-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <div className="ui-check-text">
          <span className="ui-check-label-row">
            <span className="ui-check-label">{label}</span>
            {badge && <span className="ui-option-badge">{badge}</span>}
          </span>
          {description && <span className="ui-check-desc">{description}</span>}
        </div>
      </div>
      <div className="ui-settings-row-control">{control}</div>
    </div>
  );
}
