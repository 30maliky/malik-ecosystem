import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Scroll } from "./Scroll.js";
import { CloseIcon, SearchIcon } from "./icons.js";
import { useBodyScrollLock } from "./useBodyScrollLock.js";

export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  group: string;
  keywords?: string[];
  icon?: ReactNode;
  shortcut?: string;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
  placeholder?: string;
  emptyText?: string;
}

/**
 * Centered, keyboard-first Command Palette (Ctrl+K) with Turkish-aware filtering,
 * grouped results, <Scroll fadeEdges>, ArrowUp/ArrowDown/Enter/Escape navigation,
 * and blurred zero-shadow backdrop.
 */
export function CommandPalette({
  open,
  onClose,
  items,
  placeholder = "Uygulama, sayfa veya komut ara...",
  emptyText = "Eşleşen komut bulunamadı."
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useBodyScrollLock(open);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const navModeRef = useRef<"keyboard" | "mouse">("keyboard");

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    if (!q) return items;
    return items.filter((item) => {
      const haystack = [
        item.label,
        item.description ?? "",
        item.group,
        ...(item.keywords ?? [])
      ]
        .join(" ")
        .toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [items, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const flatGroupedItems = useMemo(
    () => grouped.flatMap(([, list]) => list),
    [grouped]
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || navModeRef.current !== "keyboard") return;
    const el = itemRefs.current[activeIndex];
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Tab") {
        event.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        navModeRef.current = "keyboard";
        setActiveIndex((prev) =>
          flatGroupedItems.length > 0 ? (prev + 1) % flatGroupedItems.length : 0
        );
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        navModeRef.current = "keyboard";
        setActiveIndex((prev) =>
          flatGroupedItems.length > 0
            ? (prev - 1 + flatGroupedItems.length) % flatGroupedItems.length
            : 0
        );
        return;
      }
      if (event.key === "Enter") {
        const selected = flatGroupedItems[activeIndex];
        if (selected) {
          event.preventDefault();
          onClose();
          selected.onSelect();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (prevFocus && document.contains(prevFocus)) {
        prevFocus.focus();
      }
    };
  }, [open, flatGroupedItems, activeIndex, onClose]);

  if (!open) return null;

  let flatCursor = 0;

  const paletteNode = (
    <div
      className="ui-cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Komut Paleti"
      onClick={onClose}
    >
      <div className="panel ui-cmd-box" onClick={(e) => e.stopPropagation()}>
        <div className="ui-cmd-search">
          <span className="ui-cmd-search-icon" aria-hidden="true">
            <SearchIcon size={16} />
          </span>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-label={placeholder}
            className="ui-cmd-input"
            value={query}
            placeholder={placeholder}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="ui-cmd-clear"
              aria-label="Aramayı temizle"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              <CloseIcon size={12} />
            </button>
          )}
          <kbd className="ui-tooltip-kbd">ESC</kbd>
        </div>

        <Scroll fadeEdges className="ui-cmd-scroll">
          {grouped.length === 0 ? (
            <div className="ui-cmd-empty">{emptyText}</div>
          ) : (
            <div className="ui-cmd-results" role="listbox">
              {grouped.map(([groupName, groupItems], groupIdx) => (
                <div key={groupName} className="ui-cmd-group">
                  {groupIdx > 0 && <div className="ui-cmd-divider" role="separator" />}
                  <div className="ui-cmd-group-head">
                    <span className="ui-cmd-group-title">{groupName}</span>
                    <span className="ui-cmd-group-count">{groupItems.length}</span>
                  </div>
                  <div className="ui-cmd-list">
                    {groupItems.map((item) => {
                      const idx = flatCursor++;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          ref={(node) => {
                            itemRefs.current[idx] = node;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`ui-cmd-item ${isActive ? "is-active" : ""}`}
                          onMouseMove={() => {
                            if (activeIndex !== idx) {
                              navModeRef.current = "mouse";
                              setActiveIndex(idx);
                            }
                          }}
                          onClick={() => {
                            onClose();
                            item.onSelect();
                          }}
                        >
                          <span className="ui-cmd-item-left">
                            {item.icon && (
                              <span className="ui-cmd-item-icon" aria-hidden="true">
                                {item.icon}
                              </span>
                            )}
                            <span className="ui-cmd-item-copy">
                              <span className="ui-cmd-item-label">{item.label}</span>
                              {item.description && (
                                <span className="ui-cmd-item-desc">{item.description}</span>
                              )}
                            </span>
                          </span>
                          {item.shortcut && (
                            <kbd className="ui-tooltip-kbd">{item.shortcut}</kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Scroll>

        <div className="ui-cmd-footer">
          <div className="ui-cmd-footer-hints">
            <span>
              <kbd className="ui-tooltip-kbd">↑↓</kbd> Gezin
            </span>
            <span>
              <kbd className="ui-tooltip-kbd">Enter</kbd> Çalıştır
            </span>
            <span>
              <kbd className="ui-tooltip-kbd">Esc</kbd> Kapat
            </span>
          </div>
          <span className="ui-cmd-footer-count">{filtered.length} sonuç</span>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(paletteNode, document.body) : paletteNode;
}
