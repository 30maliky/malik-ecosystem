import type { ReactNode } from "react";
import { EmptyState } from "./EmptyState.js";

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

/* ===== SectionCard ===== */
export interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  noPadding?: boolean;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function SectionCard({
  title,
  description,
  action,
  noPadding = false,
  empty = false,
  emptyTitle = "Henüz kayıt yok",
  emptyDescription,
  emptyAction,
  className = "",
  children
}: SectionCardProps) {
  return (
    <section className={`ui-section-card ${className}`.trim()}>
      {(title || description || action) && (
        <div className="ui-section-card-head">
          <div className="ui-section-card-titles">
            {title && <h2 className="ui-section-card-title">{title}</h2>}
            {description && <p className="ui-section-card-desc">{description}</p>}
          </div>
          {action && <div className="ui-section-card-action">{action}</div>}
        </div>
      )}
      {empty ? (
        <div className="ui-section-card-body">
          <EmptyState
            compact
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
          />
        </div>
      ) : (
        <div className={noPadding ? "ui-section-card-flush" : "ui-section-card-body"}>
          {children}
        </div>
      )}
    </section>
  );
}

/* ===== StatGrid (Segmented KPI Strip) ===== */
export interface StatItem {
  id: string;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  meta?: ReactNode;
  tone?: "default" | "accent" | "success" | "danger";
}

export interface StatGridProps {
  items: StatItem[];
  columns?: 2 | 3 | 4;
  className?: string;
}

export function StatGrid({ items, columns = 4, className = "" }: StatGridProps) {
  return (
    <section
      className={`ui-stat-grid is-cols-${columns} ${className}`.trim()}
      aria-label="Özet metrikler"
    >
      {items.map((item) => (
        <div key={item.id} className="ui-stat-cell">
          <div className="ui-stat-head">
            <span className="ui-stat-label">{item.label}</span>
            {item.meta && <div className="ui-stat-meta">{item.meta}</div>}
          </div>
          <div className="ui-stat-bottom">
            <div
              className={`ui-stat-value${item.tone && item.tone !== "default" ? ` is-${item.tone}` : ""}`}
            >
              {item.value}
            </div>
            {item.sub && <div className="ui-stat-sub">{item.sub}</div>}
          </div>
        </div>
      ))}
    </section>
  );
}
