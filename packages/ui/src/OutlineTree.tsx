import type { ReactNode } from "react";

export interface OutlineTreeItem {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  status?: "default" | "active" | "done" | "upcoming";
  onClick?: () => void;
}

export interface OutlineTreeProps {
  title: ReactNode;
  badge?: ReactNode;
  items: OutlineTreeItem[];
  /** Compact density for sticky side rails and narrow panels. */
  compact?: boolean;
  className?: string;
}

/**
 * Architectural vertical-spine roadmap / outline tree with curved accent elbow connectors.
 * Ideal for lesson roadmaps ("Bu Derste Ne Göreceğiz?"), unit topic trees, and sticky section rails.
 */
export function OutlineTree({
  title,
  badge,
  items,
  compact = false,
  className = ""
}: OutlineTreeProps) {
  return (
    <div className={`ui-outline-tree${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}>
      <div className="ui-outline-header">
        <span className="ui-outline-dot" aria-hidden="true" />
        <span className="ui-outline-title">{title}</span>
        {badge !== undefined && <span className="ui-outline-count">{badge}</span>}
      </div>

      {items.length > 0 && (
        <ol className="ui-outline-list">
          {items.map((item, idx) => {
            const num = String(idx + 1).padStart(2, "0");
            const isInteractive = Boolean(item.onClick);
            const statusCls =
              item.status === "done"
                ? " is-done"
                : item.status === "active"
                  ? " is-active"
                  : item.status === "upcoming"
                    ? " is-upcoming"
                    : "";

            const inner = (
              <>
                <span className="ui-outline-row-main">
                  <span className={`ui-outline-num${statusCls}`}>{num}</span>
                  <span className="ui-outline-copy">
                    <span className="ui-outline-label">{item.label}</span>
                    {item.description && (
                      <span className="ui-outline-desc">{item.description}</span>
                    )}
                  </span>
                </span>
                {item.meta && <span className="ui-outline-meta">{item.meta}</span>}
              </>
            );

            return (
              <li key={item.id} className="ui-outline-item">
                {isInteractive ? (
                  <button
                    type="button"
                    className={`ui-outline-row is-clickable${statusCls}`}
                    onClick={item.onClick}
                  >
                    {inner}
                  </button>
                ) : (
                  <div className={`ui-outline-row${statusCls}`}>{inner}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
