import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Scroll } from "./Scroll.js";
import { Tooltip, type TooltipPlacement } from "./Tooltip.js";

export type CardVariant = "default" | "header" | "outline" | "summary";

export interface CardOutlineItem {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  status?: "default" | "active" | "done" | "upcoming";
  onClick?: () => void;
}

export interface CardSummaryMetric {
  label: string;
  value: ReactNode;
  tone?: "default" | "accent" | "success" | "warning" | "danger";
}

interface CardInteractiveProps {
  /** Optional click handler — makes the entire card interactive (no separate right button). */
  onClick?: () => void;
  /** Tooltip shown on hover when the card is clickable (e.g. where clicking navigates). */
  tooltip?: ReactNode;
  tooltipPlacement?: TooltipPlacement;
  className?: string;
}

export interface CardDefaultProps extends CardInteractiveProps {
  variant?: "default";
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  noPadding?: boolean;
  children?: ReactNode;
}

export interface CardHeaderProps {
  variant: "header";
  kicker?: string;
  title: string;
  description?: ReactNode;
  /** Optional status badges aligned to the top-right corner of the header. */
  badges?: ReactNode;
  /** Optional action buttons aligned to the bottom-right corner of the header. */
  actions?: ReactNode;
  className?: string;
}

export interface CardOutlineProps {
  variant: "outline";
  title: ReactNode;
  badge?: ReactNode;
  items: CardOutlineItem[];
  /** Compact density for sticky side rails and narrow panels. Defaults to true. */
  compact?: boolean;
  /**
   * Optional main content placed to the left of the outline rail.
   * When provided, automatically renders a two-column layout with the outline
   * pinned on the far right and consistent 24px spacing between content and rail.
   */
  children?: ReactNode;
  /** Width of the right outline rail in px (default: 268). */
  railWidth?: number;
  /** Max height of the scrollable outline list (default: "calc(100vh - 104px)"). */
  maxHeight?: string;
  className?: string;
}

export interface CardSummaryProps extends CardInteractiveProps {
  variant: "summary";
  title: ReactNode;
  description?: ReactNode;
  /** Optional circular progress percentage (0-100) rendered on the left. */
  progress?: number;
  /** Optional custom label inside the progress ring (defaults to "%<progress>"). */
  progressLabel?: string;
  /** Optional segmented metric capsule on the right side of the card. */
  metrics?: CardSummaryMetric[];
}

export type CardProps =
  | CardDefaultProps
  | CardHeaderProps
  | CardOutlineProps
  | CardSummaryProps;

function wrapClickableTooltip(
  node: ReactNode,
  onClick: (() => void) | undefined,
  tooltip: ReactNode | undefined,
  placement: TooltipPlacement = "top"
): ReactNode {
  if (!onClick || !tooltip) return node;
  return (
    <Tooltip content={tooltip} placement={placement}>
      <div className="ui-card-tooltip-anchor">{node}</div>
    </Tooltip>
  );
}

function handleInteractiveKeyDown(
  e: KeyboardEvent<HTMLElement>,
  onClick?: () => void
) {
  if (!onClick) return;
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    onClick();
  }
}

function CardOutlineInner({
  title,
  badge,
  items,
  compact = true,
  maxHeight = "calc(100vh - var(--ui-sticky-top, 82px) - 24px)",
  className = ""
}: Omit<CardOutlineProps, "variant" | "children" | "railWidth">) {
  const activeIndex = items.findIndex((item) => item.status === "active");
  const activeId = activeIndex >= 0 ? items[activeIndex]?.id : undefined;
  const activeBtnRef = useRef<HTMLButtonElement | HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [fadeState, setFadeState] = useState<{ top: boolean; bottom: boolean }>({
    top: false,
    bottom: false
  });

  useEffect(() => {
    if (!activeId) return;
    activeBtnRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);

  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;
    const viewport = bodyEl.querySelector<HTMLElement>(".ui-scroll-viewport");
    if (!viewport) return;

    const syncFade = () => {
      const hasOverflow = viewport.scrollHeight - viewport.clientHeight > 4;
      const top = hasOverflow && viewport.scrollTop > 4;
      const bottom =
        hasOverflow && viewport.scrollTop + viewport.clientHeight < viewport.scrollHeight - 4;
      setFadeState((prev) =>
        prev.top === top && prev.bottom === bottom ? prev : { top, bottom }
      );
    };

    syncFade();
    const raf = requestAnimationFrame(syncFade);
    viewport.addEventListener("scroll", syncFade, { passive: true });
    const ro = new ResizeObserver(syncFade);
    ro.observe(viewport);
    if (viewport.firstElementChild) {
      ro.observe(viewport.firstElementChild);
    }

    return () => {
      cancelAnimationFrame(raf);
      viewport.removeEventListener("scroll", syncFade);
      ro.disconnect();
    };
  }, [items.length, maxHeight]);

  return (
    <div
      className={`ui-outline-tree ui-card-outline${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}
      style={{ "--ui-outline-max-h": maxHeight } as CSSProperties}
    >
      <div className="ui-outline-header">
        <span className="ui-outline-dot" aria-hidden="true" />
        <span className="ui-outline-title">{title}</span>
        {badge !== undefined && <span className="ui-outline-count">{badge}</span>}
      </div>

      {items.length > 0 && (
        <div
          ref={bodyRef}
          className={`ui-card-outline-body${fadeState.top ? " has-fade-top" : ""}${fadeState.bottom ? " has-fade-bottom" : ""}`}
        >
          <Scroll className="ui-card-outline-scroll">
            <ol className="ui-outline-list">
              {items.map((item, idx) => {
                const num = String(idx + 1).padStart(2, "0");
                const isInteractive = Boolean(item.onClick);
                const isActive = idx === activeIndex;
                const isBelow =
                  activeIndex >= 0
                    ? idx > activeIndex
                    : item.status === "upcoming";
                const isAbove =
                  activeIndex >= 0
                    ? idx < activeIndex
                    : item.status === "done";

                const itemStateCls = isActive
                  ? " is-active-item"
                  : isBelow
                    ? " is-below-active"
                    : " is-above-active";

                const statusCls = isActive
                  ? " is-active"
                  : isBelow
                    ? " is-upcoming"
                    : isAbove || item.status === "done"
                      ? " is-done"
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
                  <li key={item.id} className={`ui-outline-item${itemStateCls}`}>
                    {isInteractive ? (
                      <button
                        ref={isActive ? (el) => { activeBtnRef.current = el; } : undefined}
                        type="button"
                        className={`ui-outline-row is-clickable${statusCls}`}
                        onClick={item.onClick}
                      >
                        {inner}
                      </button>
                    ) : (
                      <div
                        ref={isActive ? (el) => { activeBtnRef.current = el; } : undefined}
                        className={`ui-outline-row${statusCls}`}
                      >
                        {inner}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </Scroll>
        </div>
      )}
    </div>
  );
}

/**
 * Unified Card component for the Malik Design System.
 *
 * Variants:
 * - `"default"`: Standard bordered surface card (optional title, description, action, clickable + tooltip)
 * - `"header"`: Editorial page header card (kicker, title, description, badges, actions)
 * - `"outline"`: Sticky right-rail roadmap/outline card (auto two-column layout with 24px gap when wrapping children, built-in Scroll for long lists)
 * - `"summary"`: Progress ring + title/subtitle + right segmented metric capsule (no button; entire card clickable with optional tooltip)
 */
export function Card(props: CardProps) {
  if (props.variant === "header") {
    const { kicker, title, description, badges, actions, className = "" } = props;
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

  if (props.variant === "outline") {
    const {
      title,
      badge,
      items,
      compact = true,
      children,
      railWidth = 268,
      maxHeight = "calc(100vh - var(--ui-sticky-top, 82px) - 24px)",
      className = ""
    } = props;

    const outlineNode = (
      <CardOutlineInner
        title={title}
        badge={badge}
        items={items}
        compact={compact}
        maxHeight={maxHeight}
        className={children ? "" : className}
      />
    );

    if (children !== undefined) {
      return (
        <div
          className={`ui-card-outline-layout${className ? ` ${className}` : ""}`}
          style={{ "--ui-outline-rail-w": `${railWidth}px` } as CSSProperties}
        >
          <div className="ui-card-outline-main">{children}</div>
          <aside className="ui-card-outline-rail" aria-label="İçerik haritası">
            {outlineNode}
          </aside>
        </div>
      );
    }

    return outlineNode;
  }

  if (props.variant === "summary") {
    const {
      title,
      description,
      progress,
      progressLabel,
      metrics,
      onClick,
      tooltip,
      tooltipPlacement = "top",
      className = ""
    } = props;

    const clamped =
      typeof progress === "number" ? Math.max(0, Math.min(100, progress)) : null;
    const ringRadius = 23;
    const ringCirc = 2 * Math.PI * ringRadius;
    const ringOffset =
      clamped !== null ? ringCirc - (clamped / 100) * ringCirc : ringCirc;

    const summaryEl = (
      <section
        className={`ui-card-summary${onClick ? " is-clickable" : ""}${className ? ` ${className}` : ""}`}
        onClick={onClick}
        onKeyDown={(e) => handleInteractiveKeyDown(e, onClick)}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
      >
        <div className="ui-card-summary-left">
          {clamped !== null && (
            <div className="ui-card-ring-wrap" aria-label={`İlerleme %${Math.round(clamped)}`}>
              <svg width="56" height="56" className="ui-card-ring-svg">
                <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="ui-card-ring-track" />
                <circle
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  strokeWidth="4.5"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="ui-card-ring-fill"
                />
              </svg>
              <span className="ui-card-ring-pct">
                {progressLabel ?? `%${Math.round(clamped)}`}
              </span>
            </div>
          )}

          <div className="ui-card-summary-copy">
            <h2 className="ui-card-summary-title">{title}</h2>
            {description && <p className="ui-card-summary-desc">{description}</p>}
          </div>
        </div>

        {metrics && metrics.length > 0 && (
          <div className="ui-card-summary-capsule">
            {metrics.map((m, idx) => {
              const toneCls =
                m.tone === "accent"
                  ? " is-accent"
                  : m.tone === "success"
                    ? " is-success"
                    : m.tone === "warning"
                      ? " is-warning"
                      : m.tone === "danger"
                        ? " is-danger"
                        : "";
              return (
                <div key={`${m.label}-${idx}`} className="ui-card-summary-cell">
                  <span className="ui-card-summary-lbl">{m.label}</span>
                  <span className={`ui-card-summary-val${toneCls}`}>{m.value}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );

    return wrapClickableTooltip(summaryEl, onClick, tooltip, tooltipPlacement);
  }

  const {
    title,
    description,
    action,
    noPadding = false,
    children,
    onClick,
    tooltip,
    tooltipPlacement = "top",
    className = ""
  } = props;

  const hasHead = Boolean(title || description || action);

  const defaultEl = (
    <section
      className={`ui-section-card${onClick ? " is-clickable" : ""}${className ? ` ${className}` : ""}`}
      onClick={onClick}
      onKeyDown={(e) => handleInteractiveKeyDown(e, onClick)}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {hasHead && (
        <div className="ui-section-card-head">
          <div className="ui-section-card-titles">
            {title && <h2 className="ui-section-card-title">{title}</h2>}
            {description && <p className="ui-section-card-desc">{description}</p>}
          </div>
          {action && <div className="ui-section-card-action">{action}</div>}
        </div>
      )}
      {children !== undefined && (
        <div className={`ui-section-card-body${noPadding ? " is-flush" : ""}`}>
          {children}
        </div>
      )}
    </section>
  );

  return wrapClickableTooltip(defaultEl, onClick, tooltip, tooltipPlacement);
}
