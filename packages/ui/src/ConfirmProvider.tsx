import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode
} from "react";
import { Button } from "./Button.js";
import { Modal } from "./Modal.js";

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
    // If another confirm was somehow open, cancel it cleanly first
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
 * Imperative async confirmation hook:
 * `const ok = await confirm({ title: "Kaydı sil?", danger: true });`
 */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used within a ConfirmProvider");
  }
  return ctx;
}
