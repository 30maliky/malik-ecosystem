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

type PalettePhase = "closed" | "entering" | "idle" | "closing";
const PALETTE_ENTER_MS = 180;
const PALETTE_EXIT_MS = 150;

/**
 * Centered, keyboard-first Command Palette (Ctrl+K) with Turkish-aware filtering,
 * grouped results, <Scroll fadeEdges>, ArrowUp/ArrowDown/Enter/Escape navigation,
 * and symmetric enter/exit animations.
 */
export function CommandPalette({
  open,
  onClose,
  items,
  placeholder = "Uygulama, sayfa veya komut ara...",
  emptyText = "Eşleşen komut bulunamadı."
}: CommandPaletteProps) {
  const [phase, setPhase] = useState<PalettePhase>(open ? "entering" : "closed");
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useBodyScrollLock(phase !== "closed");
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const navModeRef = useRef<"keyboard" | "mouse">("keyboard");
  const wasOpenRef = useRef(open);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (open) {
      wasOpenRef.current = true;
      setPhase("entering");
      timerRef.current = setTimeout(() => setPhase("idle"), PALETTE_ENTER_MS);
      return;
    }

    if (!wasOpenRef.current) {
      setPhase("closed");
      return;
    }

    wasOpenRef.current = false;
    setPhase("closing");
    timerRef.current = setTimeout(() => setPhase("closed"), PALETTE_EXIT_MS);
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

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
    const prevFocus = document.activeElement as HTMLElement | null;
    setQuery("");
    setActiveIndex(0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => {
      if (prevFocus && document.contains(prevFocus)) {
        prevFocus.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || navModeRef.current !== "keyboard") return;
    const el = itemRefs.current[activeIndex];
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) return;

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
    };
  }, [open, flatGroupedItems, activeIndex, onClose]);

  if (phase === "closed") return null;

  let flatCursor = 0;
  const animClass = phase === "entering" ? " is-entering" : phase === "closing" ? " is-closing" : "";

  const paletteNode = (
    <div
      className={`ui-cmd-backdrop${animClass}`}
      role="dialog"
      aria-modal="true"
      aria-label="Komut Paleti"
      onClick={() => {
        if (phase !== "closing") onClose();
      }}
    >
      <div className={`panel ui-cmd-box${animClass}`} onClick={(e) => e.stopPropagation()}>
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
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
          />
          {query && (
            <button
              type="button"
              className="ui-cmd-clear"
              aria-label="Aramayı temizle"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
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
