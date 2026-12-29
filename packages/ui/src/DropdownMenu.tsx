import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "./icons.js";
import { useBodyScrollLock } from "./useBodyScrollLock.js";

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface DropdownMenuSection {
  id: string;
  label?: string;
  items: DropdownMenuItem[];
}

export interface DropdownMenuProps {
  /** Custom trigger element; receives `open` state so it can style itself cleanly. */
  trigger: (open: boolean) => ReactNode;
  sections: DropdownMenuSection[];
  align?: "left" | "right" | "stretch";
  /** Vertical opening direction. Default: "down". */
  direction?: "down" | "up";
  /** Blur everything except the trigger button and menu while open (like Modal). */
  backdrop?: boolean;
  minWidth?: number;
  className?: string;
  menuClassName?: string;
}

/**
 * Portal-rendered zero-shadow Action / Navigation DropdownMenu.
 * Renders into `document.body` with fixed viewport coordinates so parent
 * `overflow: hidden` cards and stacking contexts never clip it.
 */
const DROPDOWN_EXIT_MS = 140;

export function DropdownMenu({
  trigger,
  sections,
  align = "left",
  direction = "down",
  backdrop = false,
  minWidth = 210,
  className = "",
  menuClassName = ""
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const [triggerStyle, setTriggerStyle] = useState<CSSProperties | null>(null);
  const [resolvedDir, setResolvedDir] = useState<"down" | "up">(direction);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(open && backdrop);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
      setMenuStyle(null);
      setTriggerStyle(null);
    }, DROPDOWN_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  const updatePosition = useCallback(() => {
    const triggerEl = rootRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    setTriggerStyle({
      position: "fixed",
      top: `${Math.round(rect.top)}px`,
      left: `${Math.round(rect.left)}px`,
      width: `${Math.round(rect.width)}px`,
      height: `${Math.round(rect.height)}px`,
      zIndex: 258
    });
    const gap = 6;
    const estHeight = menuRef.current?.offsetHeight || 220;
    const maxViewportW = Math.max(180, window.innerWidth - 16);
    const width = Math.min(
      maxViewportW,
      align === "stretch"
        ? rect.width
        : Math.max(minWidth, menuRef.current?.offsetWidth || minWidth)
    );

    const spaceBelow = window.innerHeight - rect.bottom - gap - 12;
    const spaceAbove = rect.top - gap - 12;
    let dir: "down" | "up" = direction;
    if (direction === "down" && spaceBelow < estHeight && spaceAbove > spaceBelow) {
      dir = "up";
    } else if (direction === "up" && spaceAbove < estHeight && spaceBelow > spaceAbove) {
      dir = "down";
    }
    setResolvedDir(dir);

    let left = align === "right" ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));

    const availH = Math.max(140, dir === "up" ? spaceAbove : spaceBelow);
    const style: CSSProperties = {
      position: "fixed",
      left: `${Math.round(left)}px`,
      right: "auto",
      maxWidth: `${Math.round(maxViewportW)}px`,
      maxHeight: `${Math.round(availH)}px`,
      overflowY: "auto",
      zIndex: 260,
      ...(align === "stretch" ? { width: `${Math.round(width)}px` } : { minWidth: `${Math.min(minWidth, maxViewportW)}px` }),
      ...(dir === "up"
        ? { bottom: `${Math.round(window.innerHeight - rect.top + gap)}px`, top: "auto" }
        : { top: `${Math.round(rect.bottom + gap)}px`, bottom: "auto" })
    };
    setMenuStyle(style);
  }, [align, direction, minWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: PointerEvent) {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target) ||
        spotlightRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        const focusable = rootRef.current?.querySelector<HTMLElement>(
          "button, [href], [tabindex]:not([tabindex='-1'])"
        );
        focusable?.focus();
        return;
      }

      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Home" ||
        event.key === "End"
      ) {
        const menuEl = menuRef.current;
        if (!menuEl) return;
        const items = Array.from(
          menuEl.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')
        );
        if (items.length === 0) return;
        event.preventDefault();
        const activeIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        let nextIdx = 0;
        if (event.key === "ArrowDown") {
          nextIdx = activeIdx >= 0 ? (activeIdx + 1) % items.length : 0;
        } else if (event.key === "ArrowUp") {
          nextIdx = activeIdx >= 0 ? (activeIdx - 1 + items.length) % items.length : items.length - 1;
        } else if (event.key === "Home") {
          nextIdx = 0;
        } else if (event.key === "End") {
          nextIdx = items.length - 1;
        }
        items[nextIdx]?.focus();
      }
    }

    function handleForceClose() {
      setOpen(false);
    }

    function handleViewportChange() {
      updatePosition();
    }

    document.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("malik:close-dropdowns", handleForceClose);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("malik:close-dropdowns", handleForceClose);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updatePosition]);

  const visibleSections = sections.filter((s) => s.items.length > 0);

  const animStateClass = closing ? "is-closing" : "is-entering";

  const portalContent =
    rendered && typeof document !== "undefined"
      ? createPortal(
          <>
            {backdrop && (
              <div
                className={`ui-dropdown-backdrop ${animStateClass}`}
                aria-hidden="true"
                onClick={() => setOpen(false)}
              />
            )}
            {backdrop && triggerStyle && (
              <div
                ref={spotlightRef}
                className={`ui-dropdown-trigger-spotlight ${animStateClass}`}
                style={triggerStyle}
                onClick={() => setOpen((v) => !v)}
              >
                {trigger(open)}
              </div>
            )}
            <div
              ref={menuRef}
              className={`panel ui-dropdown-menu is-portal is-align-${align} is-dir-${resolvedDir} ${animStateClass} ${menuClassName}`.trim()}
              style={menuStyle ?? { position: "fixed", visibility: "hidden", zIndex: 260 }}
              role="menu"
            >
              {visibleSections.map((section, sIdx) => (
                <div key={section.id} className="ui-dropdown-section">
                  {sIdx > 0 && <div className="ui-dropdown-divider" role="separator" />}
                  {section.label && (
                    <span className="ui-dropdown-heading">{section.label}</span>
                  )}
                  <div className="ui-dropdown-list">
                    {section.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        aria-current={item.active ? "true" : undefined}
                        disabled={item.disabled}
                        className={[
                          "ui-dropdown-item",
                          item.active ? "is-active" : "",
                          item.danger ? "is-danger" : ""
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() => {
                          if (item.disabled) return;
                          setOpen(false);
                          item.onSelect();
                        }}
                      >
                        <span className="ui-dropdown-item-left">
                          {item.icon && (
                            <span className="ui-dropdown-icon" aria-hidden="true">
                              {item.icon}
                            </span>
                          )}
                          <span className="ui-dropdown-label">{item.label}</span>
                        </span>

                        <span className="ui-dropdown-item-right">
                          {item.active ? (
                            <span className="ui-dropdown-check" aria-hidden="true">
                              <CheckIcon size={12} />
                            </span>
                          ) : item.shortcut ? (
                            <kbd className="ui-tooltip-kbd">{item.shortcut}</kbd>
                          ) : null}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <div
      ref={rootRef}
      className={[
        "ui-dropdown-root",
        open ? "is-open" : "",
        backdrop ? "has-backdrop" : "",
        className
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        className="ui-dropdown-trigger-wrap"
        onClick={() => setOpen((prev) => !prev)}
      >
        {trigger(open)}
      </div>
      {portalContent}
    </div>
  );
}
