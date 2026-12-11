import { useEffect, useState, type ReactNode } from "react";
import { CheckIcon, CloseIcon } from "./icons.js";

/* ===== Universal SettingsRow (for SettingsList) ===== */
export interface SettingsRowProps {
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
  control: ReactNode;
  disabled?: boolean;
}

/**
 * Generic preference row designed to sit inside <SettingsList>, pairing an icon,
 * label, description, and optional badge on the left with any control on the right.
 */
export function SettingsRow({
  label,
  description,
  icon,
  badge,
  control,
  disabled = false
}: SettingsRowProps) {
  return (
    <div className={`ui-settings-row ${disabled ? "is-disabled" : ""}`}>
      <div className="ui-switch-left">
        {icon && (
          <span className="ui-pref-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <div className="ui-check-text">
          <span className="ui-check-label-row">
            <span className="ui-check-label">{label}</span>
            {badge && <span className="ui-option-badge">{badge}</span>}
          </span>
          {description && <span className="ui-check-desc">{description}</span>}
        </div>
      </div>
      <div className="ui-settings-row-control">{control}</div>
    </div>
  );
}

/* ===== Keyboard Shortcut Recorder ===== */
export interface ShortcutRecorderProps {
  value: string[];
  onChange: (keys: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
}

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta"]);

function formatKeyName(key: string): string {
  if (key === " ") return "Space";
  if (key === "ArrowUp") return "↑";
  if (key === "ArrowDown") return "↓";
  if (key === "ArrowLeft") return "←";
  if (key === "ArrowRight") return "→";
  if (key.length === 1) return key.toUpperCase();
  return key;
}

/**
 * Desktop-grade keyboard shortcut recorder. Click to listen, press any key combo,
 * press Escape to cancel, or click clear to reset.
 */
export function ShortcutRecorder({
  value,
  onChange,
  placeholder = "Kısayol ata...",
  disabled = false
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (!recording) return;

    function handleKeyDown(event: KeyboardEvent) {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === "Escape") {
        setRecording(false);
        return;
      }

      if (MODIFIER_KEYS.has(event.key)) return;

      const combo: string[] = [];
      if (event.ctrlKey || event.metaKey) combo.push("Ctrl");
      if (event.altKey) combo.push("Alt");
      if (event.shiftKey) combo.push("Shift");
      combo.push(formatKeyName(event.key));

      onChange(combo);
      setRecording(false);
    }

    function handleBlur() {
      setRecording(false);
    }

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
    };
  }, [recording, onChange]);

  return (
    <div className={`ui-shortcut-recorder ${recording ? "is-recording" : ""} ${disabled ? "is-disabled" : ""}`}>
      <button
        type="button"
        disabled={disabled}
        className="ui-shortcut-recorder-btn"
        onClick={() => setRecording((r) => !r)}
      >
        {recording ? (
          <span className="ui-shortcut-listening">Tuşlara basın... (Esc)</span>
        ) : value.length > 0 ? (
          <span className="ui-shortcut-keys">
            {value.map((k) => (
              <kbd key={k} className="ui-tooltip-kbd">
                {k}
              </kbd>
            ))}
          </span>
        ) : (
          <span className="ui-shortcut-placeholder">{placeholder}</span>
        )}
      </button>

      {!recording && value.length > 0 && !disabled && (
        <button
          type="button"
          className="ui-select-clear"
          aria-label="Kısayolu temizle"
          onClick={() => onChange([])}
        >
          <CloseIcon size={11} />
        </button>
      )}
    </div>
  );
}

/* ===== Color Swatches Picker ===== */
export interface ColorSwatchOption {
  value: string;
  label: string;
}

export const DEFAULT_COLOR_SWATCHES: ColorSwatchOption[] = [
  { value: "#FF9000", label: "Amber" },
  { value: "#2f7d57", label: "Adaçayı" },
  { value: "#4f6d8a", label: "Arduvaz" },
  { value: "#c45a47", label: "Kiremit" },
  { value: "#b88a28", label: "Hardal" },
  { value: "#7a5c8a", label: "Mürdüm" },
  { value: "#6b6b64", label: "Taş" }
];

export interface ColorSwatchesProps {
  value: string;
  options?: ColorSwatchOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function ColorSwatches({
  value,
  options = DEFAULT_COLOR_SWATCHES,
  onChange,
  disabled = false
}: ColorSwatchesProps) {
  return (
    <div className={`ui-color-swatches ${disabled ? "is-disabled" : ""}`} role="radiogroup" aria-label="Renk seçimi">
      {options.map((opt) => {
        const active = value.toLowerCase() === opt.value.toLowerCase();
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={opt.label}
            disabled={disabled}
            className={`ui-color-dot ${active ? "is-active" : ""}`}
            style={{ backgroundColor: opt.value }}
            onClick={() => onChange(opt.value)}
          >
            {active && <CheckIcon size={11} />}
          </button>
        );
      })}
    </div>
  );
}

/* ===== Star / Mastery Rating Control ===== */
export interface RatingProps {
  value: number;
  max?: number;
  onChange?: (value: number) => void;
  readOnly?: boolean;
  showValue?: boolean;
}

export function Rating({
  value,
  max = 5,
  onChange,
  readOnly = false,
  showValue = true
}: RatingProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const display = hovered ?? value;

  return (
    <div
      className={`ui-rating ${readOnly ? "is-readonly" : ""}`}
      role="radiogroup"
      aria-label="Derecelendirme"
      onMouseLeave={() => setHovered(null)}
    >
      <div className="ui-rating-stars">
        {Array.from({ length: max }, (_, idx) => {
          const score = idx + 1;
          const filled = score <= display;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={score === value}
              aria-label={`${score} / ${max}`}
              disabled={readOnly}
              className={`ui-rating-star ${filled ? "is-filled" : ""}`}
              onMouseEnter={() => {
                if (!readOnly) setHovered(score);
              }}
              onClick={() => {
                if (!readOnly) onChange?.(score === value ? 0 : score);
              }}
            >
              <svg
                viewBox="0 0 20 20"
                fill={filled ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
                width="17"
                height="17"
                aria-hidden="true"
              >
                <path d="M10 2.8l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8l5-.7L10 2.8z" />
              </svg>
            </button>
          );
        })}
      </div>
      {showValue && (
        <span className="ui-rating-value">
          {value} / {max}
        </span>
      )}
    </div>
  );
}
