import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Scroll } from "../Scroll.js";
import { CheckIcon, CloseIcon, SearchIcon } from "../icons.js";
import { filterSelectOptions, stepHighlightIndex, type SelectOption } from "./selectOptions.js";
import { useSelectPopover } from "./useSelectPopover.js";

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
  const {
    open,
    setOpen,
    rendered,
    closing,
    openUp,
    popoverStyle,
    triggerStyle,
    query,
    setQuery,
    rootRef,
    popoverRef,
    spotlightRef,
    searchRef
  } = useSelectPopover({ searchable, backdrop });
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selectedOptions = useMemo(
    () => options.filter((opt) => values.includes(opt.value)),
    [options, values]
  );

  const filteredOptions = useMemo(() => filterSelectOptions(options, query), [options, query]);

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
      setHighlightedIndex((prev) => stepHighlightIndex(prev, 1, filteredOptions.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) => stepHighlightIndex(prev, -1, filteredOptions.length));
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

      {rendered &&
        popoverStyle &&
        createPortal(
          <>
            {backdrop && (
              <div
                className={`ui-dropdown-backdrop ${closing ? "is-closing" : "is-entering"}`}
                aria-hidden="true"
                onClick={() => setOpen(false)}
              />
            )}
            {backdrop && triggerStyle && (
              <div
                ref={spotlightRef}
                className={`ui-select-spotlight ${closing ? "is-closing" : "is-entering"}`}
                style={triggerStyle}
                onKeyDown={handleKeyDown}
              >
                {triggerNode}
              </div>
            )}
            <div
              ref={popoverRef}
              className={`panel ui-select-popover ${openUp ? "is-dir-up" : ""} ${closing ? "is-closing" : "is-entering"}`}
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
