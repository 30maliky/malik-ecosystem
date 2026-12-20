import type { ReactNode } from "react";

export interface FarscaPanelProps {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  noPadding?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Farsça Stüdyosu'na özgü içerik paneli (ortak @malik/ui bileşeni değil).
 */
export function FarscaPanel({
  title,
  description,
  action,
  noPadding = false,
  className = "",
  children
}: FarscaPanelProps) {
  const hasHead = Boolean(title || description || action);

  return (
    <section className={`fa-panel${className ? ` ${className}` : ""}`}>
      {hasHead && (
        <div className="fa-panel-head">
          <div className="fa-panel-titles">
            {title && <h2 className="fa-panel-title">{title}</h2>}
            {description && <p className="fa-panel-desc">{description}</p>}
          </div>
          {action && <div className="fa-panel-action">{action}</div>}
        </div>
      )}
      <div className={noPadding ? "fa-panel-body is-flush" : "fa-panel-body"}>{children}</div>
    </section>
  );
}
