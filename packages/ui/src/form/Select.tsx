import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Scroll } from "../Scroll.js";
import { CheckIcon, CloseIcon, SearchIcon } from "../icons.js";
import {
  filterSelectOptions,
  findInitialHighlightIndex,
  stepHighlightIndex,
  type SelectOption
} from "./selectOptions.js";
import { useSelectPopover } from "./useSelectPopover.js";

/* ===== Custom Accessible Select Dropdown ===== */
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

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => filterSelectOptions(options, query), [options, query]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIndex(findInitialHighlightIndex(filteredOptions, value));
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
      setHighlightedIndex((prev) => stepHighlightIndex(prev, 1, filteredOptions.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) => stepHighlightIndex(prev, -1, filteredOptions.length));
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
