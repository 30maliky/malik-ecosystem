import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  MONTHS_TR,
  WEEKDAYS_TR,
  buildCalendarCells,
  computeFixedPopoverPosition,
  formatDateTr,
  isDateOutOfRange,
  parseIsoDate,
  shiftCalendarView,
  toIsoDate
} from "./dateUtils.js";

/* ===== Date Input (custom Turkish calendar popover) ===== */
export interface DateInputProps {
  id?: string;
  /** ISO date string (YYYY-MM-DD) or empty string. */
  value: string;
  min?: string;
  max?: string;
  placeholder?: string;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/**
 * Fully custom date picker: Turkish month/weekday names, Monday-first grid, min/max limits.
 * Independent of the OS region settings and of the browser's native date popup.
 */
export function DateInput({
  id,
  value,
  min,
  max,
  placeholder = "gg.aa.yyyy",
  hasError = false,
  disabled = false,
  onChange
}: DateInputProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [popStyle, setPopStyle] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const selected = parseIsoDate(value);
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const [view, setView] = useState({
    year: selected?.y ?? now.getFullYear(),
    month: selected?.m ?? now.getMonth()
  });
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!open) {
      setPopStyle(null);
      return;
    }

    const updatePos = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const position = computeFixedPopoverPosition({
        rect,
        popWidth: 288,
        minSpaceBelow: 340,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight
      });
      setOpenUp(position.openUp);
      setPopStyle(position.style);
    };

    updatePos();
    const current = parseIsoDate(valueRef.current);
    const base = new Date();
    setView({ year: current?.y ?? base.getFullYear(), month: current?.m ?? base.getMonth() });

    function handleOutsideClick(event: MouseEvent) {
      const t = event.target as Node;
      if (rootRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        rootRef.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus();
        return;
      }
      if (
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight" ||
        event.key === "ArrowUp" ||
        event.key === "ArrowDown"
      ) {
        const popEl = popRef.current;
        if (!popEl) return;
        const days = Array.from(
          popEl.querySelectorAll<HTMLButtonElement>(".ui-cal-day:not(:disabled)")
        );
        if (days.length === 0) return;
        event.preventDefault();
        const idx = days.indexOf(document.activeElement as HTMLButtonElement);
        const step =
          event.key === "ArrowRight"
            ? 1
            : event.key === "ArrowLeft"
              ? -1
              : event.key === "ArrowDown"
                ? 7
                : -7;
        const nextIdx =
          idx < 0 ? 0 : Math.max(0, Math.min(days.length - 1, idx + step));
        days[nextIdx]?.focus();
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open]);

  function shiftMonth(delta: number) {
    setView((prev) => shiftCalendarView(prev, delta));
  }

  function isOutOfRange(iso: string): boolean {
    return isDateOutOfRange(iso, min, max);
  }

  function pick(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  const cells = buildCalendarCells(view.year, view.month);

  return (
    <div
      ref={rootRef}
      className={`ui-select-root ${open ? "is-open" : ""}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          setOpen(false);
        }
      }}
    >
      <div
        id={id}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-disabled={disabled}
        className={`ui-select-trigger ${hasError ? "has-error" : ""} ${open ? "is-open" : ""} ${disabled ? "is-disabled" : ""}`}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="ui-select-trigger-content">
          <span className={`ui-select-value ${selected ? "" : "is-placeholder"}`}>
            {selected ? formatDateTr(value) : placeholder}
          </span>
        </span>
        <span className="ui-select-actions">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            width="15"
            height="15"
            aria-hidden="true"
          >
            <rect x="3" y="4.5" width="14" height="12.5" rx="2.2" />
            <path d="M3 8.5h14M7 3v3M13 3v3" strokeLinecap="round" />
          </svg>
        </span>
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popRef}
            className={`panel ui-select-popover ui-date-popover is-portal ${openUp ? "is-dir-up" : ""}`}
            style={popStyle ?? { position: "fixed", visibility: "hidden", zIndex: 260 }}
            role="dialog"
            aria-label="Tarih seç"
          >
          <div className="ui-cal-head">
            <button type="button" className="ui-cal-nav" onClick={() => shiftMonth(-12)} aria-label="Önceki yıl">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" width="13" height="13" aria-hidden="true">
                <path d="M8.5 4.2L4.7 8l3.8 3.8M12 4.2L8.2 8l3.8 3.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="ui-cal-nav" onClick={() => shiftMonth(-1)} aria-label="Önceki ay">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" width="13" height="13" aria-hidden="true">
                <path d="M10 4.2L6.2 8 10 11.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span className="ui-cal-title">
              {MONTHS_TR[view.month]} {view.year}
            </span>
            <button type="button" className="ui-cal-nav" onClick={() => shiftMonth(1)} aria-label="Sonraki ay">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" width="13" height="13" aria-hidden="true">
                <path d="M6 4.2L9.8 8 6 11.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="ui-cal-nav" onClick={() => shiftMonth(12)} aria-label="Sonraki yıl">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" width="13" height="13" aria-hidden="true">
                <path d="M4 4.2L7.8 8 4 11.8M7.5 4.2L11.3 8l-3.8 3.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          <div className="ui-cal-weekdays" aria-hidden="true">
            {WEEKDAYS_TR.map((name) => (
              <span key={name} className="ui-cal-weekday">
                {name}
              </span>
            ))}
          </div>

          <div className="ui-cal-grid">
            {cells.map((day, idx) => {
              if (day === null) return <span key={`empty-${idx}`} />;
              const iso = toIsoDate(view.year, view.month, day);
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isOutOfRange(iso)}
                  className={`ui-cal-day ${iso === value ? "is-selected" : ""} ${iso === todayIso ? "is-today" : ""}`}
                  aria-pressed={iso === value}
                  onClick={() => pick(iso)}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="ui-cal-foot">
            <button
              type="button"
              className="ui-cal-link"
              disabled={isOutOfRange(todayIso)}
              onClick={() => pick(todayIso)}
            >
              Bugün
            </button>
            <button type="button" className="ui-cal-link" onClick={() => pick("")}>
              Temizle
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
