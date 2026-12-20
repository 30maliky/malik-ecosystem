import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes
} from "react";
import { createPortal } from "react-dom";
import { Scroll } from "./Scroll.js";
import { useBodyScrollLock } from "./useBodyScrollLock.js";
import { CheckIcon, CloseIcon, SearchIcon } from "./icons.js";

/* ===== Form Container ===== */
export interface FormProps {
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  className?: string;
}

export function Form({ onSubmit, children, className = "" }: FormProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit?.(event);
  }

  return (
    <form className={`ui-form ${className}`.trim()} onSubmit={handleSubmit} noValidate>
      {children}
    </form>
  );
}

/* ===== Form Row (Responsive 2 or 3 columns) ===== */
export interface FormRowProps {
  columns?: 2 | 3;
  children: ReactNode;
}

export function FormRow({ columns = 2, children }: FormRowProps) {
  return <div className={`ui-form-row ui-form-row-${columns}`}>{children}</div>;
}

/* ===== Form Field Wrapper ===== */
export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  children
}: FormFieldProps) {
  return (
    <div className={`ui-field ${error ? "has-error" : ""}`}>
      <label className="ui-field-label" htmlFor={htmlFor}>
        <span>{label}</span>
        {required && (
          <span className="ui-field-required" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children}

      {error ? (
        <span className="ui-field-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="ui-field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

/* ===== Text / Email / Number / Password Input ===== */
export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  ref?: Ref<HTMLInputElement>;
  size?: "sm" | "md";
  hasError?: boolean;
  leftAddon?: ReactNode;
  rightAddon?: ReactNode;
  /** Shows a live 4-bar password strength meter when type="password". */
  showStrength?: boolean;
}

function getPasswordStrength(value: string): { score: number; label: string; level: string } {
  if (!value) return { score: 0, label: "", level: "" };
  let score = 0;
  if (value.length >= 6) score += 1;
  if (value.length >= 10) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/[0-9]/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 1;

  if (score <= 1) return { score: 1, label: "Zayıf", level: "weak" };
  if (score === 2) return { score: 2, label: "Orta", level: "fair" };
  if (score === 3) return { score: 3, label: "Güçlü", level: "good" };
  return { score: 4, label: "Çok Güçlü", level: "strong" };
}

export function Input({
  ref,
  type = "text",
  size = "md",
  hasError = false,
  leftAddon,
  rightAddon,
  showStrength = false,
  className = "",
  value,
  ...rest
}: InputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword && showPassword ? "text" : type;
  const strength =
    isPassword && showStrength && typeof value === "string"
      ? getPasswordStrength(value)
      : null;

  return (
    <div className="ui-input-group">
      <div
        className={`ui-input-wrap ui-input-${size} ${hasError ? "has-error" : ""} ${rest.disabled ? "is-disabled" : ""}`}
      >
        {leftAddon && <span className="ui-input-addon">{leftAddon}</span>}

        <input
          ref={ref}
          type={resolvedType}
          value={value}
          className={`ui-input ${className}`.trim()}
          spellCheck={false}
          {...rest}
        />

        {isPassword ? (
          <button
            type="button"
            className="ui-input-toggle"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
            tabIndex={-1}
          >
            {showPassword ? "Gizle" : "Göster"}
          </button>
        ) : (
          rightAddon && <span className="ui-input-addon">{rightAddon}</span>
        )}
      </div>

      {strength && strength.score > 0 && (
        <div className="ui-strength">
          <div className="ui-strength-bars" aria-hidden="true">
            {[1, 2, 3, 4].map((bar) => (
              <span
                key={bar}
                className={`ui-strength-bar ${bar <= strength.score ? `is-${strength.level}` : ""}`}
              />
            ))}
          </div>
          <span className={`ui-strength-label is-${strength.level}`}>{strength.label}</span>
        </div>
      )}
    </div>
  );
}

/* ===== Textarea with auto-resize, integrated footer bar, copy & clear ===== */
export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
  showCount?: boolean;
  /** Automatically grows textarea height to fit content (hides browser resize handle). Default: true. */
  autoResize?: boolean;
  /** Show a 1-click copy action in the integrated footer when non-empty. */
  copyable?: boolean;
  /** Optional clear callback showing a mini "Temizle" action when non-empty. */
  onClear?: () => void;
}

export function Textarea({
  hasError = false,
  showCount = false,
  autoResize = true,
  copyable = false,
  onClear,
  maxLength,
  value,
  className = "",
  ...rest
}: TextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const strValue = typeof value === "string" ? value : "";
  const currentLength = strValue.length;
  const ratio = maxLength ? currentLength / maxLength : 0;
  const countTone = ratio >= 1 ? "is-danger" : ratio >= 0.85 ? "is-warning" : "";

  useEffect(() => {
    if (!autoResize) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [strValue, autoResize]);

  const showFooter = (showCount && maxLength !== undefined) || copyable || Boolean(onClear);

  function handleCopy() {
    if (!strValue || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(strValue).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  }

  return (
    <div
      className={`ui-textarea-box ${hasError ? "has-error" : ""} ${rest.disabled ? "is-disabled" : ""}`}
    >
      <Scroll className="ui-textarea-scroll">
        <textarea
          ref={textareaRef}
          className={`ui-textarea ${autoResize ? "is-auto" : ""} ${className}`.trim()}
          maxLength={maxLength}
          value={value}
          spellCheck={false}
          {...rest}
        />
      </Scroll>
      {showFooter && (
        <div className="ui-textarea-footer">
          <div className="ui-textarea-footer-left">
            {showCount && maxLength !== undefined && (
              <span className={`ui-char-count ${countTone}`}>
                {currentLength} / {maxLength}
              </span>
            )}
          </div>
          <div className="ui-textarea-footer-actions">
            {copyable && currentLength > 0 && (
              <button type="button" className="ui-textarea-action" onClick={handleCopy}>
                {copied ? "Kopyalandı" : "Kopyala"}
              </button>
            )}
            {onClear && currentLength > 0 && !rest.disabled && (
              <button type="button" className="ui-textarea-action" onClick={onClear}>
                Temizle
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ===== Custom Accessible Select Dropdown ===== */
export interface SelectOption {
  value: string;
  label: string;
  badge?: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectProps {
  id?: string;
  value: string;
  options: SelectOption[];
  placeholder?: string;
  emptyLabel?: string;
  searchable?: boolean;
  clearable?: boolean;
  /** Blurs and dims the background when open (keeping only the trigger & menu sharp). */
  backdrop?: boolean;
  searchPlaceholder?: string;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export function Select({
  id,
  value,
  options,
  placeholder = "Seçiniz...",
  emptyLabel = "Seçenek yok",
  searchable = false,
  clearable = false,
  backdrop = false,
  searchPlaceholder = "Seçenek ara...",
  hasError = false,
  disabled = false,
  onChange
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties | undefined>(undefined);
  const [triggerStyle, setTriggerStyle] = useState<CSSProperties | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useBodyScrollLock(open && backdrop);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.badge && opt.badge.toLowerCase().includes(q)) ||
        (opt.description && opt.description.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setPopoverStyle(undefined);
      setTriggerStyle(undefined);
      return;
    }

    const updatePosition = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const vpW = window.visualViewport?.width ?? window.innerWidth;
      const vpH = window.visualViewport?.height ?? window.innerHeight;
      setTriggerStyle({
        position: "fixed",
        top: Math.round(rect.top),
        left: Math.round(rect.left),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        fontSize: window.getComputedStyle(
          rootRef.current?.querySelector(".ui-select-trigger") ?? document.body
        ).fontSize,
        zIndex: 258
      });
      const spaceBelow = vpH - rect.bottom - 14;
      const spaceAbove = rect.top - 14;
      const shouldOpenUp = spaceBelow < 240 && spaceAbove > spaceBelow;
      setOpenUp(shouldOpenUp);
      const maxViewportW = Math.max(180, vpW - 16);
      const minPanelW = vpW <= 640 ? Math.min(maxViewportW, Math.max(rect.width, 220)) : Math.max(rect.width, 250);
      const width = Math.min(maxViewportW, minPanelW);
      const maxLeft = Math.max(8, vpW - width - 8);
      const left = Math.min(Math.max(8, rect.left), maxLeft);
      const maxPanelH = vpW <= 640 ? 300 : 380;
      const availH = Math.max(160, Math.min(maxPanelH, shouldOpenUp ? spaceAbove : spaceBelow));
      setPopoverStyle(
        shouldOpenUp
          ? {
              position: "fixed",
              left: Math.round(left),
              bottom: Math.round(window.innerHeight - rect.top + 6),
              top: "auto",
              width: Math.round(width),
              maxHeight: `${Math.round(availH)}px`,
              zIndex: 260
            }
          : {
              position: "fixed",
              left: Math.round(left),
              top: Math.round(rect.bottom + 6),
              bottom: "auto",
              width: Math.round(width),
              maxHeight: `${Math.round(availH)}px`,
              zIndex: 260
            }
      );
    };

    updatePosition();

    if (searchable) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }

    function handleOutsideClick(event: PointerEvent) {
      const target = event.target as Node;
      const insideRoot = rootRef.current?.contains(target);
      const insideMenu = popoverRef.current?.contains(target);
      const insideSpotlight = spotlightRef.current?.contains(target);
      if (!insideRoot && !insideMenu && !insideSpotlight) {
        setOpen(false);
      }
    }

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", handleOutsideClick);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", handleOutsideClick);
    };
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;
    const activeIdx = filteredOptions.findIndex((opt) => opt.value === value && !opt.disabled);
    setHighlightedIndex(activeIdx >= 0 ? activeIdx : 0);
  }, [open, value, filteredOptions]);

  function handleSelect(option: SelectOption) {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
  }

  function handleKeyDown(event: ReactKeyboardEvent) {
    if (disabled) return;

    if (!open) {
      if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target && !target.disabled) {
        handleSelect(target);
      }
    }
  }

  const isEmpty = options.length === 0;
  const isDisabled = disabled || isEmpty;
  const effectivePlaceholder = isEmpty ? emptyLabel : placeholder;

  const triggerNode = (
    <div
      id={id}
      role="combobox"
      tabIndex={isDisabled ? -1 : 0}
      aria-expanded={open}
      aria-haspopup="listbox"
      aria-disabled={isDisabled}
      className={`ui-select-trigger ${hasError ? "has-error" : ""} ${open ? "is-open" : ""} ${isDisabled ? "is-disabled" : ""}`}
      onClick={() => {
        if (!isDisabled) setOpen((prev) => !prev);
      }}
    >
      <span className="ui-select-trigger-content">
        {selectedOption?.badge && (
          <span className="ui-select-badge">{selectedOption.badge}</span>
        )}
        <span className={`ui-select-value ${selectedOption ? "" : "is-placeholder"}`}>
          {selectedOption ? selectedOption.label : effectivePlaceholder}
        </span>
      </span>

      <span className="ui-select-actions">
        {clearable && selectedOption && !isDisabled && (
          <button
            type="button"
            className="ui-select-clear"
            aria-label="Seçimi temizle"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
          >
            <CloseIcon size={11} />
          </button>
        )}
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          width="15"
          height="15"
          className={`ui-select-arrow ${open ? "is-open" : ""}`}
          aria-hidden="true"
        >
          <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );

  return (
    <div
      ref={rootRef}
      className={`ui-select-root ${open ? "is-open" : ""}`}
      onKeyDown={handleKeyDown}
    >
      {triggerNode}

      {open &&
        popoverStyle &&
        createPortal(
          <>
            {backdrop && (
              <div
                className="ui-dropdown-backdrop"
                aria-hidden="true"
                onClick={() => setOpen(false)}
              />
            )}
            {backdrop && triggerStyle && (
              <div
                ref={spotlightRef}
                className="ui-select-spotlight"
                style={triggerStyle}
                onKeyDown={handleKeyDown}
              >
                {triggerNode}
              </div>
            )}
            <div
              ref={popoverRef}
              className={`panel ui-select-popover ${openUp ? "is-dir-up" : ""}`}
              style={popoverStyle}
              role="listbox"
              onKeyDown={handleKeyDown}
            >
            {searchable && (
              <div className="ui-select-search">
                <SearchIcon size={14} />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                />
                {query && (
                  <button
                    type="button"
                    className="ui-select-clear"
                    aria-label="Aramayı temizle"
                    onClick={() => setQuery("")}
                  >
                    <CloseIcon size={11} />
                  </button>
                )}
              </div>
            )}

            <Scroll className="ui-select-scroll" fadeEdges>
              <div className="ui-select-list-inner">
                {filteredOptions.length === 0 ? (
                  <div className="ui-select-empty">Sonuç bulunamadı.</div>
                ) : (
                  filteredOptions.map((opt, index) => {
                    const isSelected = opt.value === value;
                    const isHighlighted = index === highlightedIndex;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        className={[
                          "ui-select-option",
                          isSelected ? "is-selected" : "",
                          isHighlighted ? "is-highlighted" : ""
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onMouseEnter={() => setHighlightedIndex(index)}
                        onClick={() => handleSelect(opt)}
                      >
                        <span className="ui-select-option-main">
                          {opt.badge && <span className="ui-select-badge">{opt.badge}</span>}
                          <span className="ui-select-option-text">
                            <span className="ui-select-option-label">{opt.label}</span>
                            {opt.description && (
                              <span className="ui-select-option-desc">{opt.description}</span>
                            )}
                          </span>
                        </span>
                        {isSelected && (
                          <span className="ui-select-check" aria-hidden="true">
                            <CheckIcon size={13} />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </Scroll>
          </div>
          </>,
          document.body
        )}
    </div>
  );
}

/* ===== Multi-Select with Removable Tag Chips ===== */
export interface MultiSelectProps {
  id?: string;
  values: string[];
  options: SelectOption[];
  placeholder?: string;
  emptyLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Blurs and dims the background when open (keeping only the trigger & menu sharp). */
  backdrop?: boolean;
  /** Renders a single-line compact summary inside narrow triggers instead of wrapping tag chips. */
  compactLabel?: boolean;
  /** Noun used in compact summary when 2+ items are selected (default: "seçili"). */
  selectionUnit?: string;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (values: string[]) => void;
}

export function MultiSelect({
  id,
  values,
  options,
  placeholder = "Birden fazla seçin...",
  searchable = true,
  searchPlaceholder = "Seçenek ara...",
  backdrop = false,
  compactLabel = false,
  selectionUnit = "seçili",
  hasError = false,
  disabled = false,
  onChange
}: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties | undefined>(undefined);
  const [triggerStyle, setTriggerStyle] = useState<CSSProperties | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useBodyScrollLock(open && backdrop);

  const selectedOptions = useMemo(
    () => options.filter((opt) => values.includes(opt.value)),
    [options, values]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.badge && opt.badge.toLowerCase().includes(q)) ||
        (opt.description && opt.description.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setPopoverStyle(undefined);
      setTriggerStyle(undefined);
      return;
    }

    const updatePosition = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const vpW = window.visualViewport?.width ?? window.innerWidth;
      const vpH = window.visualViewport?.height ?? window.innerHeight;
      setTriggerStyle({
        position: "fixed",
        top: Math.round(rect.top),
        left: Math.round(rect.left),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        fontSize: window.getComputedStyle(
          rootRef.current?.querySelector(".ui-select-trigger") ?? document.body
        ).fontSize,
        zIndex: 258
      });
      const spaceBelow = vpH - rect.bottom - 14;
      const spaceAbove = rect.top - 14;
      const shouldOpenUp = spaceBelow < 240 && spaceAbove > spaceBelow;
      setOpenUp(shouldOpenUp);
      const maxViewportW = Math.max(180, vpW - 16);
      const minPanelW = vpW <= 640 ? Math.min(maxViewportW, Math.max(rect.width, 220)) : Math.max(rect.width, 250);
      const width = Math.min(maxViewportW, minPanelW);
      const maxLeft = Math.max(8, vpW - width - 8);
      const left = Math.min(Math.max(8, rect.left), maxLeft);
      const maxPanelH = vpW <= 640 ? 300 : 380;
      const availH = Math.max(160, Math.min(maxPanelH, shouldOpenUp ? spaceAbove : spaceBelow));
      setPopoverStyle(
        shouldOpenUp
          ? {
              position: "fixed",
              left: Math.round(left),
              bottom: Math.round(window.innerHeight - rect.top + 6),
              top: "auto",
              width: Math.round(width),
              maxHeight: `${Math.round(availH)}px`,
              zIndex: 260
            }
          : {
              position: "fixed",
              left: Math.round(left),
              top: Math.round(rect.bottom + 6),
              bottom: "auto",
              width: Math.round(width),
              maxHeight: `${Math.round(availH)}px`,
              zIndex: 260
            }
      );
    };

    updatePosition();

    if (searchable) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }

    function handleOutsideClick(event: PointerEvent) {
      const target = event.target as Node;
      const insideRoot = rootRef.current?.contains(target);
      const insideMenu = popoverRef.current?.contains(target);
      const insideSpotlight = spotlightRef.current?.contains(target);
      if (!insideRoot && !insideMenu && !insideSpotlight) {
        setOpen(false);
      }
    }

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", handleOutsideClick);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", handleOutsideClick);
    };
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIndex(0);
  }, [open, filteredOptions]);

  function toggleValue(targetValue: string) {
    if (values.includes(targetValue)) {
      onChange(values.filter((v) => v !== targetValue));
    } else {
      onChange([...values, targetValue]);
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent) {
    if (disabled) return;

    if (!open) {
      if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target && !target.disabled) {
        toggleValue(target.value);
      }
    }
  }

  const triggerNode = (
    <div
      id={id}
      role="combobox"
      tabIndex={disabled ? -1 : 0}
      aria-expanded={open}
      aria-haspopup="listbox"
      className={`ui-select-trigger ${compactLabel ? "" : "ui-multiselect-trigger"} ${hasError ? "has-error" : ""} ${open ? "is-open" : ""}`}
      onClick={() => {
        if (!disabled) setOpen((prev) => !prev);
      }}
    >
      {compactLabel ? (
        <span className="ui-select-trigger-content">
          {selectedOptions.length === 0 ? (
            <span className="ui-select-value is-placeholder">{placeholder}</span>
          ) : selectedOptions.length === 1 ? (
            <span className="ui-select-value">{selectedOptions[0]?.label}</span>
          ) : (
            <>
              <span className="ui-select-badge">{selectedOptions.length}</span>
              <span className="ui-select-value">
                {selectedOptions.length} {selectionUnit}
              </span>
            </>
          )}
        </span>
      ) : (
        <div className="ui-chip-list">
          {selectedOptions.length === 0 ? (
            <span className="ui-select-value is-placeholder">{placeholder}</span>
          ) : (
            selectedOptions.map((opt) => (
              <span key={opt.value} className="ui-tag-chip">
                <span>{opt.label}</span>
                <button
                  type="button"
                  className="ui-tag-remove"
                  aria-label={`${opt.label} kaldır`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleValue(opt.value);
                  }}
                >
                  <CloseIcon size={10} />
                </button>
              </span>
            ))
          )}
        </div>
      )}

      <span className="ui-select-actions">
        {selectedOptions.length > 0 && !disabled && (
          <button
            type="button"
            className="ui-select-clear"
            aria-label="Tümünü temizle"
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
          >
            <CloseIcon size={11} />
          </button>
        )}
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          width="15"
          height="15"
          className={`ui-select-arrow ${open ? "is-open" : ""}`}
          aria-hidden="true"
        >
          <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );

  return (
    <div
      ref={rootRef}
      className={`ui-select-root ${open ? "is-open" : ""}`}
      onKeyDown={handleKeyDown}
    >
      {triggerNode}

      {open &&
        popoverStyle &&
        createPortal(
          <>
            {backdrop && (
              <div
                className="ui-dropdown-backdrop"
                aria-hidden="true"
                onClick={() => setOpen(false)}
              />
            )}
            {backdrop && triggerStyle && (
              <div
                ref={spotlightRef}
                className="ui-select-spotlight"
                style={triggerStyle}
                onKeyDown={handleKeyDown}
              >
                {triggerNode}
              </div>
            )}
            <div
              ref={popoverRef}
              className={`panel ui-select-popover ${openUp ? "is-dir-up" : ""}`}
              style={popoverStyle}
              role="listbox"
              aria-multiselectable="true"
              onKeyDown={handleKeyDown}
            >
            {searchable && (
              <div className="ui-select-search">
                <SearchIcon size={14} />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                />
                {query && (
                  <button
                    type="button"
                    className="ui-select-clear"
                    aria-label="Aramayı temizle"
                    onClick={() => setQuery("")}
                  >
                    <CloseIcon size={11} />
                  </button>
                )}
              </div>
            )}

            <Scroll className="ui-select-scroll" fadeEdges>
              <div className="ui-select-list-inner">
                {filteredOptions.length === 0 ? (
                  <div className="ui-select-empty">Sonuç bulunamadı.</div>
                ) : (
                  filteredOptions.map((opt, index) => {
                    const isSelected = values.includes(opt.value);
                    const isHighlighted = index === highlightedIndex;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        className={[
                          "ui-select-option",
                          isSelected ? "is-selected" : "",
                          isHighlighted ? "is-highlighted" : ""
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onMouseEnter={() => setHighlightedIndex(index)}
                        onClick={() => toggleValue(opt.value)}
                      >
                        <span className="ui-select-option-main">
                          <span className={`ui-check-box ${isSelected ? "is-checked" : ""}`} aria-hidden="true">
                            {isSelected ? <CheckIcon size={11} /> : null}
                          </span>
                          {opt.badge && <span className="ui-select-badge">{opt.badge}</span>}
                          <span className="ui-select-option-text">
                            <span className="ui-select-option-label">{opt.label}</span>
                            {opt.description && (
                              <span className="ui-select-option-desc">{opt.description}</span>
                            )}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </Scroll>

          <div className="ui-select-footer">
            <span className="ui-select-footer-count">
              {selectedOptions.length} / {options.length} seçildi
            </span>
            <div className="ui-select-footer-actions">
              {selectedOptions.length < options.filter((o) => !o.disabled).length && (
                <button
                  type="button"
                  className="ui-cal-link"
                  onClick={() =>
                    onChange(options.filter((o) => !o.disabled).map((o) => o.value))
                  }
                >
                  Tümünü seç
                </button>
              )}
              {selectedOptions.length > 0 && (
                <button
                  type="button"
                  className="ui-cal-link"
                  onClick={() => onChange([])}
                >
                  Temizle
                </button>
              )}
            </div>
          </div>
          </div>
          </>,
          document.body
        )}
    </div>
  );
}

/* ===== Grouped Settings List (macOS / Linear style divided rows) ===== */
export interface SettingsListProps {
  children: ReactNode;
  className?: string;
}

export function SettingsList({ children, className = "" }: SettingsListProps) {
  return <div className={`ui-settings-list ${className}`.trim()}>{children}</div>;
}

/* ===== Checkbox ===== */
export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  badge?: string;
  /** "card" wraps the checkbox in a full clickable preference row. */
  variant?: "default" | "card";
  disabled?: boolean;
}

export function Checkbox({
  checked,
  onChange,
  label,
  description,
  badge,
  variant = "default",
  disabled = false
}: CheckboxProps) {
  const id = useId();
  return (
    <label
      className={`ui-check ${variant === "card" ? "ui-check-card" : ""} ${checked ? "is-checked" : ""} ${disabled ? "is-disabled" : ""}`}
      htmlFor={id}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="ui-check-native"
      />
      <span className={`ui-check-box ${checked ? "is-checked" : ""}`} aria-hidden="true">
        {checked ? <CheckIcon size={11} /> : null}
      </span>
      <span className="ui-check-text">
        <span className="ui-check-label-row">
          <span className="ui-check-label">{label}</span>
          {badge && <span className="ui-option-badge">{badge}</span>}
        </span>
        {description && <span className="ui-check-desc">{description}</span>}
      </span>
    </label>
  );
}

/* ===== Switch (Toggle) ===== */
export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
  disabled?: boolean;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  icon,
  badge,
  disabled = false
}: SwitchProps) {
  return (
    <div className={`ui-switch-row ${disabled ? "is-disabled" : ""}`}>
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
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`ui-switch ${checked ? "is-checked" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="ui-switch-thumb" />
      </button>
    </div>
  );
}

/* ===== Radio Group ===== */
export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
}

export interface RadioGroupProps {
  name: string;
  value: string;
  options: RadioOption[];
  onChange: (value: string) => void;
}

export function RadioGroup({ name, value, options, onChange }: RadioGroupProps) {
  return (
    <div className="ui-radio-group" role="radiogroup" aria-label={name}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`ui-radio-card ${selected ? "is-selected" : ""}`}
            onClick={() => onChange(opt.value)}
          >
            <div className="ui-radio-head">
              {opt.icon ? (
                <span className={`ui-pref-icon ${selected ? "is-selected" : ""}`} aria-hidden="true">
                  {opt.icon}
                </span>
              ) : (
                <span className={`ui-radio-dot ${selected ? "is-selected" : ""}`} aria-hidden="true" />
              )}
              <span className="ui-check-text">
                <span className="ui-check-label-row">
                  <span className="ui-check-label">{opt.label}</span>
                  {opt.badge && <span className="ui-option-badge">{opt.badge}</span>}
                </span>
                {opt.description && <span className="ui-check-desc">{opt.description}</span>}
              </span>
              {opt.icon && (
                <span className={`ui-radio-dot ui-radio-dot-end ${selected ? "is-selected" : ""}`} aria-hidden="true" />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* ===== Checkbox Group (Multi-select Card Grid matching RadioGroup) ===== */
export interface CheckboxOption {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: string;
  disabled?: boolean;
}

export interface CheckboxGroupProps {
  name: string;
  values: string[];
  options: CheckboxOption[];
  onChange: (values: string[]) => void;
}

export function CheckboxGroup({ name, values, options, onChange }: CheckboxGroupProps) {
  function toggle(val: string) {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  }

  return (
    <div className="ui-radio-group" role="group" aria-label={name}>
      {options.map((opt) => {
        const checked = values.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            role="checkbox"
            aria-checked={checked}
            disabled={opt.disabled}
            className={`ui-radio-card ${checked ? "is-selected" : ""}`}
            onClick={() => toggle(opt.value)}
          >
            <div className="ui-radio-head">
              {opt.icon ? (
                <span className={`ui-pref-icon ${checked ? "is-selected" : ""}`} aria-hidden="true">
                  {opt.icon}
                </span>
              ) : (
                <span className={`ui-check-box ${checked ? "is-checked" : ""}`} aria-hidden="true">
                  {checked ? <CheckIcon size={11} /> : null}
                </span>
              )}
              <span className="ui-check-text">
                <span className="ui-check-label-row">
                  <span className="ui-check-label">{opt.label}</span>
                  {opt.badge && <span className="ui-option-badge">{opt.badge}</span>}
                </span>
                {opt.description && <span className="ui-check-desc">{opt.description}</span>}
              </span>
              {opt.icon && (
                <span className={`ui-check-box ui-radio-dot-end ${checked ? "is-checked" : ""}`} aria-hidden="true">
                  {checked ? <CheckIcon size={11} /> : null}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* ===== Form Actions Bar ===== */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="ui-form-actions">{children}</div>;
}

/* ===== Number Input with Stepper (- / +) ===== */
export interface NumberInputProps {
  id?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function NumberInput({
  id,
  value,
  min = -Infinity,
  max = Infinity,
  step = 1,
  suffix,
  hasError = false,
  disabled = false,
  onChange
}: NumberInputProps) {
  function clamp(next: number) {
    return Math.min(max, Math.max(min, Number(next.toFixed(4))));
  }

  return (
    <div className={`ui-number-wrap ${hasError ? "has-error" : ""} ${disabled ? "is-disabled" : ""}`}>
      <button
        type="button"
        className="ui-number-btn"
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - step))}
        aria-label="Azalt"
      >
        −
      </button>

      <input
        id={id}
        type="number"
        className="ui-number-input"
        value={value}
        min={Number.isFinite(min) ? min : undefined}
        max={Number.isFinite(max) ? max : undefined}
        step={step}
        disabled={disabled}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (!Number.isNaN(parsed)) {
            onChange(clamp(parsed));
          }
        }}
      />

      {suffix && <span className="ui-input-addon">{suffix}</span>}

      <button
        type="button"
        className="ui-number-btn"
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + step))}
        aria-label="Artır"
      >
        +
      </button>
    </div>
  );
}

/* ===== Range Slider ===== */
export interface RangeSliderProps {
  id?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function RangeSlider({
  id,
  value,
  min = 0,
  max = 100,
  step = 1,
  unit = "",
  disabled = false,
  onChange
}: RangeSliderProps) {
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;

  return (
    <div className="ui-slider-wrap">
      <div className="ui-slider-top">
        <span className="ui-slider-bound">
          {min}
          {unit}
        </span>
        <span className="ui-slider-value">
          {value}
          {unit}
        </span>
        <span className="ui-slider-bound">
          {max}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        className="ui-slider"
        style={{ "--slider-pct": `${percent}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/* ===== Segmented Control ===== */
export interface SegmentedOption {
  value: string;
  label: string;
}

export interface SegmentedControlProps {
  value: string;
  options: SegmentedOption[];
  onChange: (value: string) => void;
}

export function SegmentedControl({ value, options, onChange }: SegmentedControlProps) {
  return (
    <div className="ui-segmented" role="radiogroup">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            className={`ui-segmented-btn ${active ? "is-active" : ""}`}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ===== Freeform Tag Input (Enter / Comma to add) ===== */
export interface TagInputProps {
  id?: string;
  tags: string[];
  placeholder?: string;
  maxTags?: number;
  hasError?: boolean;
  onChange: (tags: string[]) => void;
}

export function TagInput({
  id,
  tags,
  placeholder = "Etiket yazıp Enter'a basın...",
  maxTags = 8,
  hasError = false,
  onChange
}: TagInputProps) {
  const [draft, setDraft] = useState("");

  function commitTag(raw: string) {
    const clean = raw.trim().replace(/,+$/, "");
    if (!clean) return;
    if (tags.length >= maxTags) return;
    if (tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...tags, clean]);
    setDraft("");
  }

  return (
    <div className={`ui-tag-input-wrap ${hasError ? "has-error" : ""}`}>
      {tags.map((tag) => (
        <span key={tag} className="ui-tag-chip">
          <span>{tag}</span>
          <button
            type="button"
            className="ui-tag-remove"
            aria-label={`${tag} etiketini sil`}
            onClick={() => onChange(tags.filter((t) => t !== tag))}
          >
            <CloseIcon size={10} />
          </button>
        </span>
      ))}
      <input
        id={id}
        type="text"
        className="ui-tag-input"
        value={draft}
        placeholder={tags.length >= maxTags ? `Maksimum ${maxTags} etiket` : placeholder}
        disabled={tags.length >= maxTags}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commitTag(draft);
          } else if (e.key === "Backspace" && !draft && tags.length > 0) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => commitTag(draft)}
      />
    </div>
  );
}

/* ===== Date Input ===== */
/* ===== Date Input (custom Turkish calendar popover) ===== */
const MONTHS_TR = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık"
];
const WEEKDAYS_TR = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseIsoDate(value: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
}

function toIsoDate(y: number, m: number, d: number): string {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`;
}

function formatDateTr(value: string): string {
  const parsed = parseIsoDate(value);
  return parsed ? `${pad2(parsed.d)}.${pad2(parsed.m + 1)}.${parsed.y}` : "";
}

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

  useEffect(() => {
    if (!open) {
      setPopStyle(null);
      return;
    }

    const updatePos = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const popWidth = 288;
      const up = window.innerHeight - rect.bottom < 340 && rect.top > (window.innerHeight - rect.bottom);
      setOpenUp(up);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - popWidth - 8));
      setPopStyle({
        position: "fixed",
        left: `${Math.round(left)}px`,
        width: `${popWidth}px`,
        zIndex: 260,
        ...(up
          ? { bottom: `${Math.round(window.innerHeight - rect.top + 6)}px`, top: "auto" }
          : { top: `${Math.round(rect.bottom + 6)}px`, bottom: "auto" })
      });
    };

    updatePos();
    const current = parseIsoDate(value);
    const base = new Date();
    setView({ year: current?.y ?? base.getFullYear(), month: current?.m ?? base.getMonth() });

    function handleOutsideClick(event: MouseEvent) {
      const t = event.target as Node;
      if (rootRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open]);

  function shiftMonth(delta: number) {
    setView((prev) => {
      const total = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
    });
  }

  function isOutOfRange(iso: string): boolean {
    return Boolean((min && iso < min) || (max && iso > max));
  }

  function pick(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  const firstOffset = (new Date(view.year, view.month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: firstOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
  ];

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

/* ===== Drag & Drop File Dropzone ===== */
export interface FileDropzoneProps {
  files: File[];
  accept?: string;
  multiple?: boolean;
  maxSizeMb?: number;
  onChange: (files: File[]) => void;
  onError?: (message: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileDropzone({
  files,
  accept,
  multiple = true,
  maxSizeMb = 10,
  onChange,
  onError
}: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function ingestFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const maxBytes = maxSizeMb * 1024 * 1024;
    const accepted: File[] = [];

    for (const file of Array.from(list)) {
      if (file.size > maxBytes) {
        onError?.(`"${file.name}" dosyası ${maxSizeMb} MB sınırını aşıyor.`);
        continue;
      }
      accepted.push(file);
    }

    if (accepted.length === 0) return;
    onChange(multiple ? [...files, ...accepted] : [accepted[0]!]);
  }

  return (
    <div className="ui-dropzone-wrap">
      <div
        role="button"
        tabIndex={0}
        className={`ui-dropzone ${dragging ? "is-dragging" : ""}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          ingestFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="ui-dropzone-native"
          onChange={(e) => {
            ingestFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <strong className="ui-dropzone-title">Dosyaları buraya sürükleyin veya seçin</strong>
        <span className="ui-dropzone-sub">
          Maksimum {maxSizeMb} MB {accept ? `· ${accept}` : "· Tüm dosya türleri"}
        </span>
      </div>

      {files.length > 0 && (
        <ul className="ui-file-list">
          {files.map((file, idx) => (
            <li key={`${file.name}-${idx}`} className="ui-file-item">
              <div className="ui-file-meta">
                <span className="ui-file-name">{file.name}</span>
                <span className="ui-file-size">{formatFileSize(file.size)}</span>
              </div>
              <button
                type="button"
                className="ui-select-clear"
                aria-label={`${file.name} kaldır`}
                onClick={() => onChange(files.filter((_, i) => i !== idx))}
              >
                <CloseIcon size={11} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ===== Time Input (custom 24h picker with typing support) ===== */
const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));

function parseTime(value: string): { h: string; m: string } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? { h: match[1]!, m: match[2]! } : null;
}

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
      const popWidth = 220;
      const up = window.innerHeight - rect.bottom < 290 && rect.top > (window.innerHeight - rect.bottom);
      setOpenUp(up);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - popWidth - 8));
      setPopStyle({
        position: "fixed",
        left: `${Math.round(left)}px`,
        width: `${popWidth}px`,
        zIndex: 260,
        ...(up
          ? { bottom: `${Math.round(window.innerHeight - rect.top + 6)}px`, top: "auto" }
          : { top: `${Math.round(rect.bottom + 6)}px`, bottom: "auto" })
      });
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
    if (parseTime(draft)) {
      if (draft !== value) onChange(draft);
    } else if (draft.trim() === "") {
      if (value !== "") onChange("");
    } else {
      setDraft(value);
    }
  }

  function handleType(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    const formatted = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
    setDraft(formatted);
    if (parseTime(formatted)) onChange(formatted);
  }

  function pickNow() {
    const now = new Date();
    onChange(`${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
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
