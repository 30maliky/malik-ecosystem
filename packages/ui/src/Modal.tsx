import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button.js";
import { Scroll } from "./Scroll.js";
import { CloseIcon } from "./icons.js";
import { useBodyScrollLock } from "./useBodyScrollLock.js";

export type ModalVariant = "default" | "danger" | "info";
type ModalPhase = "closed" | "entering" | "idle" | "closing";

export interface ModalProps {
  open: boolean;
  title: string;
  /** Optional custom icon displayed to the left of the title in the Top bar. */
  icon?: ReactNode;
  variant?: ModalVariant;
  /** Optional main content rendered in the Middle section. */
  children?: ReactNode;
  /** Optional Bottom bar (e.g. action buttons). Omitted completely if not provided. */
  footer?: ReactNode;
  /** Optional custom max width in pixels. Default: 460. */
  maxWidth?: number;
  /** Whether clicking outside the modal (or pressing Escape) closes it. Default: true. */
  closeOnBackdropClick?: boolean;
  onClose: () => void;
}

const ENTER_DURATION_MS = 210;
const EXIT_DURATION_MS = 180;
const SHAKE_DURATION_MS = 380;

function DefaultModalIcon({ variant }: { variant: ModalVariant }) {
  if (variant === "danger") {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" width="17" height="17">
        <path d="M10 3.2L17.2 16H2.8L10 3.2z" strokeLinejoin="round" />
        <path d="M10 8v3.6M10 14h.01" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" width="17" height="17">
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9v4.2M10 6.6h.01" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Reusable 3-section Box Modal (Top / Middle / Optional Bottom) with explicit
 * entering -> idle -> closing animation phases so shake feedback never replays entrance.
 */
const modalStack: symbol[] = [];

const handleBlockedDismissRefSymbol = Symbol;
void handleBlockedDismissRefSymbol;

export function Modal({
  open,
  title,
  icon,
  variant = "default",
  children,
  footer,
  maxWidth,
  closeOnBackdropClick = true,
  onClose
}: ModalProps) {
  const titleId = useId();
  const [phase, setPhase] = useState<ModalPhase>(open ? "entering" : "closed");
  const [shaking, setShaking] = useState(false);

  useBodyScrollLock(phase !== "closed");

  const boxRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(open);
  const phaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Freeze last open content during the exit animation so clearing caller state
  // (e.g. `setSelected(null)`) never collapses the modal into an empty Top bar flash.
  const frozenRef = useRef({ title, icon, variant, children, footer, maxWidth });
  if (open) {
    frozenRef.current = { title, icon, variant, children, footer, maxWidth };
  }
  const active = open ? { title, icon, variant, children, footer, maxWidth } : frozenRef.current;

  useEffect(() => {
    if (phaseTimerRef.current) {
      clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }

    if (open) {
      wasOpenRef.current = true;
      setPhase("entering");
      phaseTimerRef.current = setTimeout(() => {
        setPhase("idle");
      }, ENTER_DURATION_MS);
      return;
    }

    if (!wasOpenRef.current) {
      setPhase("closed");
      return;
    }

    wasOpenRef.current = false;
    setPhase("closing");
    phaseTimerRef.current = setTimeout(() => {
      setPhase("closed");
    }, EXIT_DURATION_MS);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => {
      const box = boxRef.current;
      if (!box) return;
      const focusable = box.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      (focusable ?? box).focus();
    });

    return () => {
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === "function" && document.contains(prev)) {
        prev.focus();
      }
      previousFocusRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const triggerShake = useCallback(() => {
    if (shakeTimerRef.current) {
      clearTimeout(shakeTimerRef.current);
    }
    setShaking(false);
    requestAnimationFrame(() => {
      setShaking(true);
      shakeTimerRef.current = setTimeout(() => {
        setShaking(false);
      }, SHAKE_DURATION_MS);
    });
  }, []);

  const handleBlockedDismiss = useCallback(() => {
    if (closeOnBackdropClick) {
      onClose();
    } else {
      triggerShake();
    }
  }, [closeOnBackdropClick, onClose, triggerShake]);

  useEffect(() => {
    if (!open) return;
    const modalId = Symbol("modal");
    modalStack.push(modalId);

    function handleKeyDown(event: KeyboardEvent) {
      if (modalStack[modalStack.length - 1] !== modalId) return;

      if (event.key === "Escape") {
        event.preventDefault();
        handleBlockedDismiss();
        return;
      }

      if (event.key === "Tab" && boxRef.current) {
        const focusables = Array.from(
          boxRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (!boxRef.current.contains(active) || active === boxRef.current) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && active === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      const idx = modalStack.lastIndexOf(modalId);
      if (idx >= 0) modalStack.splice(idx, 1);
    };
  }, [open, handleBlockedDismiss]);

  if (phase === "closed") return null;

  const backdropClass =
    phase === "entering"
      ? "ui-modal-backdrop is-entering"
      : phase === "closing"
        ? "ui-modal-backdrop is-closing"
        : "ui-modal-backdrop";

  const boxClass = [
    "panel ui-modal-box",
    phase === "entering" ? "is-entering" : "",
    phase === "closing" ? "is-closing" : "",
    shaking ? "is-shaking" : ""
  ]
    .filter(Boolean)
    .join(" ");

  const modalNode = (
    <div
      className={backdropClass}
      onClick={handleBlockedDismiss}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        className={boxClass}
        style={active.maxWidth ? { maxWidth: `${active.maxWidth}px` } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {/* TOP: Icon + Title on left, Close (X) always on far right */}
        <div className="ui-modal-top">
          <div className="ui-modal-top-left">
            <div className={`ui-modal-icon ui-modal-icon-${active.variant}`} aria-hidden="true">
              {active.icon ?? <DefaultModalIcon variant={active.variant} />}
            </div>
            <h3 id={titleId} className="ui-modal-title">
              {active.title}
            </h3>
          </div>

          <button
            type="button"
            className="icon-btn ui-modal-close"
            onClick={onClose}
            aria-label="Kapat"
          >
            <CloseIcon size={14} />
          </button>
        </div>

        {/* MIDDLE: Main content with unified Scroll */}
        {active.children && (
          <Scroll className="ui-modal-scroll">
            <div className="ui-modal-middle">{active.children}</div>
          </Scroll>
        )}

        {/* BOTTOM: Optional footer */}
        {active.footer && <div className="ui-modal-bottom">{active.footer}</div>}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Highlights the modal and confirm button as a destructive action. */
  danger?: boolean;
  closeOnBackdropClick?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 * Built-in Confirmation Provider powered directly by Modal.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const resolverRef = useRef<((result: boolean) => void) | null>(null);

  const settle = useCallback((result: boolean) => {
    setOpen(false);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    resolve?.(result);
  }, []);

  const confirm = useCallback<ConfirmFn>((nextOptions) => {
    if (resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }
    setOptions(nextOptions);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={open}
        title={options?.title ?? ""}
        variant={options?.danger ? "danger" : "default"}
        closeOnBackdropClick={options?.closeOnBackdropClick ?? true}
        onClose={() => settle(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => settle(false)}>
              {options?.cancelLabel ?? "Vazgeç"}
            </Button>
            <Button
              variant={options?.danger ? "danger" : "primary"}
              onClick={() => settle(true)}
            >
              {options?.confirmLabel ?? "Onayla"}
            </Button>
          </>
        }
      >
        {options?.description && (
          <div className="modal-copy">{options.description}</div>
        )}
      </Modal>
    </ConfirmContext.Provider>
  );
}

/**
 * Imperative async confirmation hook powered by Modal:
 * `const ok = await confirm({ title: "Kaydı sil?", danger: true });`
 */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used within a ConfirmProvider");
  }
  return ctx;
}
