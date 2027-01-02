import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";

import { CloseIcon } from "./icons.js";

export type ToastVariant = "info" | "success" | "warning" | "danger";

export type ToastPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  position?: ToastPosition;
  /** Duration in milliseconds before auto-dismissing. Default: 3500ms. */
  durationMs?: number;
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  position: ToastPosition;
  durationMs: number;
  closing: boolean;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const EXIT_DURATION_MS = 220;

const POSITIONS: ToastPosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right"
];

function ToastIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case "success":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" width="16" height="16">
          <circle cx="10" cy="10" r="7" />
          <path d="M7 10.2l2 2 4.2-4.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "warning":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" width="16" height="16">
          <path d="M10 3.4L17 16H3L10 3.4z" strokeLinejoin="round" />
          <path d="M10 8v3.4M10 13.8h.01" strokeLinecap="round" />
        </svg>
      );
    case "danger":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" width="16" height="16">
          <circle cx="10" cy="10" r="7" />
          <path d="M7.5 7.5l5 5M12.5 7.5l-5 5" strokeLinecap="round" />
        </svg>
      );
    case "info":
      return (
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" width="16" height="16">
          <circle cx="10" cy="10" r="7" />
          <path d="M10 9v4M10 6.6h.01" strokeLinecap="round" />
        </svg>
      );
  }
}

/**
 * Global toast notification provider supporting 6 screen positions with
 * position-aware directional enter & exit animations, 4 semantic variants,
 * and automatic timed dismissal with a visual progress bar.
 */
export function ToastProvider({
  children,
  paused = false
}: {
  children: ReactNode;
  /** When true (e.g. fullscreen boot/transition loader active), incoming toasts are queued until unpaused. */
  paused?: boolean;
}) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pausedRef = useRef(paused);
  const queuedRef = useRef<ToastItem[]>([]);
  pausedRef.current = paused;

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }

    // Play directional exit animation before removing from DOM
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, closing: true } : item))
    );

    const removeTimer = setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
      timersRef.current.delete(`exit-${id}`);
    }, EXIT_DURATION_MS);

    timersRef.current.set(`exit-${id}`, removeTimer);
  }, []);

  const dismissAll = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      clearTimeout(timer);
    }
    timersRef.current.clear();
    queuedRef.current = [];
    setItems([]);
  }, []);

  const scheduleToastItem = useCallback(
    (next: ToastItem) => {
      setItems((prev) => [...prev, next]);
      if (next.durationMs > 0) {
        const timer = setTimeout(() => {
          dismiss(next.id);
        }, next.durationMs);
        timersRef.current.set(next.id, timer);
      }
    },
    [dismiss]
  );

  // Never overlap toasts with fullscreen loading splashes; flush queued toasts right when splash ends
  useEffect(() => {
    if (paused) {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
      setItems([]);
      return;
    }

    if (queuedRef.current.length > 0) {
      const pending = queuedRef.current;
      queuedRef.current = [];
      for (const next of pending) {
        scheduleToastItem(next);
      }
    }
  }, [paused, scheduleToastItem]);

  const toast = useCallback(
    (options: ToastOptions) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const next: ToastItem = {
        id,
        title: options.title,
        description: options.description,
        variant: options.variant ?? "info",
        position: options.position ?? "bottom-right",
        durationMs: options.durationMs ?? 3500,
        closing: false
      };

      if (pausedRef.current) {
        queuedRef.current.push(next);
        return id;
      }

      scheduleToastItem(next);
      return id;
    },
    [scheduleToastItem]
  );

  const value = useMemo(
    () => ({ toast, dismiss, dismissAll }),
    [toast, dismiss, dismissAll]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {POSITIONS.map((position) => {
        const group = items.filter((item) => item.position === position);
        if (group.length === 0) return null;

        return (
          <div
            key={position}
            className={`ui-toast-stack ui-toast-${position}`}
            role="region"
            aria-live="polite"
            aria-label="Bildirimler"
          >
            {group.map((item) => (
              <div
                key={item.id}
                className={`panel ui-toast ui-toast-${item.variant} ${item.closing ? "is-closing" : "is-open"}`}
              >
                <div className="ui-toast-icon" aria-hidden="true">
                  <ToastIcon variant={item.variant} />
                </div>

                <div className="ui-toast-content">
                  <strong className="ui-toast-title">{item.title}</strong>
                  {item.description && (
                    <p className="ui-toast-description">{item.description}</p>
                  )}
                </div>

                <button
                  type="button"
                  className="ui-toast-close"
                  onClick={() => dismiss(item.id)}
                  aria-label="Bildirimi kapat"
                >
                  <CloseIcon size={12} />
                </button>

                {item.durationMs > 0 && (
                  <div
                    className="ui-toast-progress"
                    style={{ animationDuration: `${item.durationMs}ms` }}
                  />
                )}
              </div>
            ))}
          </div>
        );
      })}
    </ToastContext.Provider>
  );
}

/**
 * Hook for triggering global timed alerts from any page or module.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside a <ToastProvider>");
  }
  return ctx;
}
