import type { ReactNode } from "react";

/* ===== Editorial PageHeader ===== */
export interface PageHeaderProps {
  kicker?: string;
  title: string;
  description?: ReactNode;
  /** Optional status badges aligned to the top-right corner of the header. */
  badges?: ReactNode;
  /** Optional action buttons aligned to the bottom-right corner of the header. */
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  kicker,
  title,
  description,
  badges,
  actions,
  className = ""
}: PageHeaderProps) {
  return (
    <header className={`ui-page-header ${className}`.trim()}>
      <div className="ui-page-header-copy">
        {kicker && <span className="ui-page-header-kicker">{kicker}</span>}
        <h1 className="ui-page-header-title">{title}</h1>
        {description && <p className="ui-page-header-desc">{description}</p>}
      </div>
      {(badges || actions) && (
        <div className="ui-page-header-aside">
          {badges && <div className="ui-page-header-badges">{badges}</div>}
          {actions && <div className="ui-page-header-actions">{actions}</div>}
        </div>
      )}
    </header>
  );
}
