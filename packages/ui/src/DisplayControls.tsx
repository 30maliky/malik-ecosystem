import { useState, type ReactNode } from "react";
import { CloseIcon } from "./icons.js";

/* ===== Badge ===== */
export type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger";

export interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  /** Optional leading status dot. */
  dot?: boolean;
  onRemove?: () => void;
  className?: string;
}

export function Badge({
  children,
  variant = "neutral",
  dot = false,
  onRemove,
  className = ""
}: BadgeProps) {
  return (
    <span className={`ui-badge ui-badge-${variant} ${className}`.trim()}>
      {dot && <span className="ui-badge-dot" aria-hidden="true" />}
      <span>{children}</span>
      {onRemove && (
        <button
          type="button"
          className="ui-badge-remove"
          aria-label="Kaldır"
          onClick={onRemove}
        >
          <CloseIcon size={10} />
        </button>
      )}
    </span>
  );
}

/* ===== Progress Bar ===== */
export type ProgressVariant = "accent" | "success" | "warning" | "danger";

export interface ProgressProps {
  /** Current value (0–100). Ignored when `indeterminate` is true. */
  value?: number;
  label?: string;
  showValue?: boolean;
  variant?: ProgressVariant;
  indeterminate?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function Progress({
  value = 0,
  label,
  showValue = true,
  variant = "accent",
  indeterminate = false,
  size = "md",
  className = ""
}: ProgressProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className={`ui-progress-wrap ${className}`.trim()}>
      {(label || (showValue && !indeterminate)) && (
        <div className="ui-progress-head">
          {label && <span className="ui-progress-label">{label}</span>}
          {showValue && !indeterminate && (
            <span className="ui-progress-val">%{clamped}</span>
          )}
        </div>
      )}
      <div
        className={`ui-progress-track ui-progress-${size}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={indeterminate ? undefined : clamped}
        aria-label={label ?? "İlerleme"}
      >
        <div
          className={`ui-progress-fill ui-progress-fill-${variant} ${indeterminate ? "is-indeterminate" : ""}`}
          style={indeterminate ? undefined : { width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

/* ===== Tabs ===== */
export interface TabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
  disabled?: boolean;
  content?: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  className?: string;
}

export function Tabs({
  items,
  value,
  defaultValue,
  onChange,
  className = ""
}: TabsProps) {
  const [internal, setInternal] = useState<string>(defaultValue ?? items[0]?.id ?? "");
  const activeId = value ?? internal;
  const activeItem = items.find((item) => item.id === activeId);

  function select(id: string) {
    if (value === undefined) setInternal(id);
    onChange?.(id);
  }

  return (
    <div className={`ui-tabs ui-tabs-underline ${className}`.trim()}>
      <div className="ui-tabs-list" role="tablist">
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={item.disabled}
              className={`ui-tab-btn ${isActive ? "is-active" : ""}`}
              onClick={() => select(item.id)}
            >
              {item.icon && (
                <span className="ui-tab-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="ui-tab-badge">{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {activeItem?.content !== undefined && (
        <div className="ui-tab-panel" role="tabpanel">
          {activeItem.content}
        </div>
      )}
    </div>
  );
}

/* ===== Accordion ===== */
export interface AccordionItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  content: ReactNode;
}

export interface AccordionProps {
  items: AccordionItem[];
  /** Allow multiple items to be open at once. Default: false. */
  multiple?: boolean;
  defaultOpenIds?: string[];
  className?: string;
}

export function Accordion({
  items,
  multiple = false,
  defaultOpenIds = [],
  className = ""
}: AccordionProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(defaultOpenIds));

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(multiple ? prev : []);
      if (prev.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <div className={`ui-accordion ${className}`.trim()}>
      {items.map((item) => {
        const isOpen = openIds.has(item.id);
        return (
          <div key={item.id} className={`ui-accordion-item ${isOpen ? "is-open" : ""}`}>
            <button
              type="button"
              className="ui-accordion-trigger"
              aria-expanded={isOpen}
              onClick={() => toggle(item.id)}
            >
              <div className="ui-accordion-head">
                <span className="ui-accordion-title">{item.title}</span>
                {item.subtitle && <span className="ui-accordion-sub">{item.subtitle}</span>}
              </div>
              <div className="ui-accordion-right">
                {item.badge && <span className="ui-option-badge">{item.badge}</span>}
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  width="14"
                  height="14"
                  className={`ui-accordion-chevron ${isOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                >
                  <path d="M4.5 6.2L8 9.8l3.5-3.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </button>

            <div className={`ui-accordion-collapse ${isOpen ? "is-open" : ""}`}>
              <div className="ui-accordion-inner">
                <div className="ui-accordion-body">{item.content}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
