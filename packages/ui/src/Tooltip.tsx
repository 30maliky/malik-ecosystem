import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";

export type TooltipPlacement = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  /** Text or rich node rendered inside the tooltip bubble. */
  content: ReactNode;
  /** Optional keyboard shortcut keycaps displayed next to the label (e.g. ["K"] or ["Alt", "H"]). */
  shortcut?: string[];
  placement?: TooltipPlacement;
  /** Delay in milliseconds before showing on hover. Default: 220ms. */
  delayMs?: number;
  disabled?: boolean;
  children: ReactElement<{
    onMouseEnter?: (e: MouseEvent) => void;
    onMouseLeave?: (e: MouseEvent) => void;
    onMouseDown?: (e: MouseEvent) => void;
    onFocus?: (e: FocusEvent) => void;
    onBlur?: (e: FocusEvent) => void;
    "aria-describedby"?: string;
  }>;
}

const GAP = 8;
const VIEWPORT_MARGIN = 8;

let lastInputWasPointer = false;
let modalityListenersAttached = false;

function ensureModalityListeners(): void {
  if (modalityListenersAttached || typeof window === "undefined") return;
  modalityListenersAttached = true;
  document.documentElement.dataset.inputModality = "pointer";
  window.addEventListener(
    "pointerdown",
    () => {
      lastInputWasPointer = true;
      document.documentElement.dataset.inputModality = "pointer";
    },
    true
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Tab" || e.key.startsWith("Arrow")) {
        lastInputWasPointer = false;
        document.documentElement.dataset.inputModality = "keyboard";
      }
    },
    true
  );
}

function isTouchDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

/**
 * Portal-rendered, zero-shadow Tooltip with viewport auto-flip, edge clamping,
 * optional keyboard shortcut keycaps, and automatic touch-device suppression.
 */
export function Tooltip({
  content,
  shortcut,
  placement = "top",
  delayMs = 220,
  disabled = false,
  children
}: TooltipProps) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    resolvedPlacement: TooltipPlacement;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    resolvedPlacement: placement,
    ready: false
  });

  const triggerElRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoveredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    hoveredRef.current = false;
    clearTimer();
    setOpen(false);
    setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
  }, [clearTimer]);

  useEffect(() => {
    ensureModalityListeners();
  }, []);

  const scheduleOpen = useCallback(
    (target: HTMLElement | null, trigger: "hover" | "focus") => {
      if (disabled || !content || isTouchDevice() || !target) return;
      if (typeof document !== "undefined" && typeof document.hasFocus === "function" && !document.hasFocus()) {
        return;
      }
      if (trigger === "focus" && lastInputWasPointer) {
        return;
      }

      if (trigger === "hover") {
        hoveredRef.current = true;
      }

      triggerElRef.current = target;
      clearTimer();

      const verifyAndOpen = () => {
        if (typeof document !== "undefined" && typeof document.hasFocus === "function" && !document.hasFocus()) {
          return;
        }
        if (trigger === "hover" && !hoveredRef.current) return;
        if (trigger === "focus" && lastInputWasPointer) return;
        setOpen(true);
      };

      if (delayMs <= 0) {
        verifyAndOpen();
        return;
      }
      timerRef.current = setTimeout(verifyAndOpen, delayMs);
    },
    [disabled, content, delayMs, clearTimer]
  );

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  useEffect(() => {
    if (!open) return;

    const handleClose = () => hide();
    const handleVisibility = () => {
      if (document.hidden) hide();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };

    window.addEventListener("scroll", handleClose, true);
    window.addEventListener("resize", handleClose);
    window.addEventListener("blur", handleClose);
    window.addEventListener("pointerdown", handleClose, true);
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("scroll", handleClose, true);
      window.removeEventListener("resize", handleClose);
      window.removeEventListener("blur", handleClose);
      window.removeEventListener("pointerdown", handleClose, true);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [open, hide]);

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerElRef.current;
    const tip = tooltipRef.current;
    if (!trigger || !tip) return;

    const tRect = trigger.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let resolved: TooltipPlacement = placement;

    // Auto-flip if preferred side overflows viewport
    if (placement === "top" && tRect.top - tipRect.height - GAP < VIEWPORT_MARGIN) {
      resolved = "bottom";
    } else if (placement === "bottom" && tRect.bottom + tipRect.height + GAP > vh - VIEWPORT_MARGIN) {
      resolved = "top";
    } else if (placement === "left" && tRect.left - tipRect.width - GAP < VIEWPORT_MARGIN) {
      resolved = "right";
    } else if (placement === "right" && tRect.right + tipRect.width + GAP > vw - VIEWPORT_MARGIN) {
      resolved = "left";
    }

    let top = 0;
    let left = 0;

    if (resolved === "top") {
      top = tRect.top - tipRect.height - GAP;
      left = tRect.left + (tRect.width - tipRect.width) / 2;
    } else if (resolved === "bottom") {
      top = tRect.bottom + GAP;
      left = tRect.left + (tRect.width - tipRect.width) / 2;
    } else if (resolved === "left") {
      top = tRect.top + (tRect.height - tipRect.height) / 2;
      left = tRect.left - tipRect.width - GAP;
    } else {
      top = tRect.top + (tRect.height - tipRect.height) / 2;
      left = tRect.right + GAP;
    }

    // Clamp cleanly inside viewport bounds
    left = Math.max(VIEWPORT_MARGIN, Math.min(vw - tipRect.width - VIEWPORT_MARGIN, left));
    top = Math.max(VIEWPORT_MARGIN, Math.min(vh - tipRect.height - VIEWPORT_MARGIN, top));

    setCoords({ top, left, resolvedPlacement: resolved, ready: true });
  }, [open, placement, content, shortcut]);

  if (!isValidElement(children)) {
    return children;
  }

  const childProps = children.props;

  const enhancedChild = cloneElement(children, {
    "aria-describedby": open ? tooltipId : childProps["aria-describedby"],
    onMouseEnter: (e: MouseEvent) => {
      childProps.onMouseEnter?.(e);
      scheduleOpen(e.currentTarget as HTMLElement, "hover");
    },
    onMouseLeave: (e: MouseEvent) => {
      childProps.onMouseLeave?.(e);
      hide();
    },
    onMouseDown: (e: MouseEvent) => {
      childProps.onMouseDown?.(e);
      hide();
    },
    onFocus: (e: FocusEvent) => {
      childProps.onFocus?.(e);
      scheduleOpen(e.currentTarget as HTMLElement, "focus");
    },
    onBlur: (e: FocusEvent) => {
      childProps.onBlur?.(e);
      hide();
    }
  });

  return (
    <>
      {enhancedChild}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            className={`ui-tooltip ui-tooltip-${coords.resolvedPlacement} ${coords.ready ? "is-ready" : ""}`}
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
          >
            <span className="ui-tooltip-text">{content}</span>
            {shortcut && shortcut.length > 0 && (
              <span className="ui-tooltip-keys" aria-hidden="true">
                {shortcut.map((k) => (
                  <kbd key={k} className="ui-tooltip-kbd">
                    {k}
                  </kbd>
                ))}
              </span>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
