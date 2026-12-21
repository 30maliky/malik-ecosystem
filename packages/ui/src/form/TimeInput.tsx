import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Scroll } from "../Scroll.js";
import { computeFixedPopoverPosition } from "./dateUtils.js";
import {
  HOURS,
  MINUTES,
  formatClockTime,
  formatTypedTime,
  parseTime,
  resolveTimeDraft
} from "./timeUtils.js";

/* ===== Time Input (custom 24h picker with typing support) ===== */
export interface TimeInputProps {
  id?: string;
  /** 24h time string (HH:MM) or empty string. */
  value: string;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/**
 * Fully custom 24-hour time picker: type HH:MM directly or pick from hour/minute columns.
 * Independent of the OS 12/24h setting and of the browser's native time popup.
 */
export function TimeInput({
  id,
  value,
  hasError = false,
  disabled = false,
  onChange
}: TimeInputProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [popStyle, setPopStyle] = useState<CSSProperties | null>(null);
  const [draft, setDraft] = useState(value);
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const parsed = parseTime(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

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
        popWidth: 220,
        minSpaceBelow: 290,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight
      });
      setOpenUp(position.openUp);
      setPopStyle(position.style);
    };

    updatePos();

    function handleOutsideClick(event: MouseEvent) {
      const t = event.target as Node;
      if (rootRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);

    requestAnimationFrame(() => {
      popRef.current?.querySelectorAll<HTMLElement>(".ui-time-option.is-selected").forEach((el) => {
        const viewport = el.closest<HTMLElement>(".ui-scroll-viewport");
        if (viewport) {
          viewport.scrollTop = el.offsetTop - viewport.clientHeight / 2 + el.clientHeight / 2;
        }
      });
    });

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open]);

  function commitDraft() {
    const result = resolveTimeDraft(draft, value);
    if (result.action === "emit") onChange(result.value);
    else if (result.action === "reset-draft") setDraft(value);
  }

  function handleType(raw: string) {
    const formatted = formatTypedTime(raw);
    setDraft(formatted);
    if (parseTime(formatted)) onChange(formatted);
  }

  function pickNow() {
    onChange(formatClockTime(new Date()));
    setOpen(false);
  }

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
      <div className={`ui-input-wrap ${hasError ? "has-error" : ""} ${disabled ? "is-disabled" : ""}`}>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          placeholder="ss:dd"
          maxLength={5}
          value={draft}
          disabled={disabled}
          className="ui-input"
          onClick={() => {
            if (!disabled) setOpen(true);
          }}
          onChange={(event) => handleType(event.target.value)}
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitDraft();
            if (event.key === "ArrowDown" && !open) {
              event.preventDefault();
              setOpen(true);
            }
          }}
        />
        <button
          type="button"
          className="ui-input-toggle ui-time-toggle"
          disabled={disabled}
          aria-label="Saat seç"
          onClick={() => setOpen((prev) => !prev)}
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            width="15"
            height="15"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="M10 6v4.2l2.8 1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popRef}
            className={`panel ui-select-popover ui-time-popover is-portal ${openUp ? "is-dir-up" : ""}`}
            style={popStyle ?? { position: "fixed", visibility: "hidden", zIndex: 260 }}
            role="dialog"
            aria-label="Saat seç"
          >
          <div className="ui-time-cols">
            <Scroll className="ui-time-col">
              <div className="ui-time-list">
                {HOURS.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    className={`ui-time-option ${parsed?.h === hour ? "is-selected" : ""}`}
                    onClick={() => onChange(`${hour}:${parsed?.m ?? "00"}`)}
                  >
                    {hour}
                  </button>
                ))}
              </div>
            </Scroll>
            <Scroll className="ui-time-col">
              <div className="ui-time-list">
                {MINUTES.map((minute) => (
                  <button
                    key={minute}
                    type="button"
                    className={`ui-time-option ${parsed?.m === minute ? "is-selected" : ""}`}
                    onClick={() => {
                      onChange(`${parsed?.h ?? "00"}:${minute}`);
                      setOpen(false);
                    }}
                  >
                    {minute}
                  </button>
                ))}
              </div>
            </Scroll>
          </div>

          <div className="ui-cal-foot">
            <button type="button" className="ui-cal-link" onClick={pickNow}>
              Şimdi
            </button>
            <button
              type="button"
              className="ui-cal-link"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Temizle
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
