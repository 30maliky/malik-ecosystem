import type { ReactNode } from "react";

/* ===== Grouped Settings List (macOS / Linear style divided rows) ===== */
export interface SettingsListProps {
  children: ReactNode;
  className?: string;
}

export function SettingsList({ children, className = "" }: SettingsListProps) {
  return <div className={`ui-settings-list ${className}`.trim()}>{children}</div>;
}
