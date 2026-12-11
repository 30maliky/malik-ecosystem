import {
  useEffect,
  useRef,
  useState,
  type ReactNode
} from "react";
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
 * Reusable zero-shadow Action / Navigation DropdownMenu with sections, dividers,
 * icons, active checkmarks, danger items, shortcut badges, Escape and outside-click close.
 */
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
  const rootRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(open && backdrop);

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const visibleSections = sections.filter((s) => s.items.length > 0);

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
      {open && backdrop && (
        <div
          className="ui-dropdown-backdrop"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}

      <div
        className="ui-dropdown-trigger-wrap"
        onClick={() => setOpen((prev) => !prev)}
      >
        {trigger(open)}
      </div>

      {open && (
        <div
          className={`panel ui-dropdown-menu is-align-${align} is-dir-${direction} ${menuClassName}`.trim()}
          style={align === "stretch" ? undefined : { minWidth: `${minWidth}px` }}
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
      )}
    </div>
  );
}
