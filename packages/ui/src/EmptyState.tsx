import type { ReactNode } from "react";

export interface EmptyStateProps {
  /** Optional icon rendered inside a subtle 1px-bordered badge above the title. */
  icon?: ReactNode;
  title: string;
  description?: string;
  /** Optional primary/secondary action button(s). */
  action?: ReactNode;
  /** Compact variant for inline panels or tables. */
  compact?: boolean;
  className?: string;
}

function DefaultEmptyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" width="22" height="22">
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M3.5 10h17M8.5 14.5h7" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Unified zero-shadow empty state card for lists, tables, search results,
 * and first-run module screens.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className = ""
}: EmptyStateProps) {
  return (
    <div className={`ui-empty-state ${compact ? "is-compact" : ""} ${className}`.trim()}>
      <div className="ui-empty-icon" aria-hidden="true">
        {icon ?? <DefaultEmptyIcon />}
      </div>
      <strong className="ui-empty-title">{title}</strong>
      {description && <p className="ui-empty-desc">{description}</p>}
      {action && <div className="ui-empty-action">{action}</div>}
    </div>
  );
}
