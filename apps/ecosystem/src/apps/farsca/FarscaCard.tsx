import type { ReactNode } from "react";
import { EmptyState } from "@malik/ui";

export interface FarscaCardProps {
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

export function FarscaCard({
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
}: FarscaCardProps) {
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
          <EmptyState compact title={emptyTitle} description={emptyDescription} action={emptyAction} />
        </div>
      ) : (
        <div className={noPadding ? "ui-section-card-flush" : "ui-section-card-body"}>
          {children}
        </div>
      )}
    </section>
  );
}
