import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmProvider, Modal, useConfirm } from "../src/index";

describe("Modal", () => {
  it("does not render into the DOM when open is false", () => {
    render(
      <Modal open={false} title="Gizli Pencere" onClose={vi.fn()}>
        İçerik
      </Modal>
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders via portal into document.body with accessible dialog attributes and optional footer", () => {
    render(
      <Modal
        open={true}
        title="Örnek Modal"
        footer={<button type="button">Kaydet</button>}
        onClose={vi.fn()}
      >
        <p>Modal gövdesi</p>
      </Modal>
    );

    const dialog = screen.getByRole("dialog", { name: "Örnek Modal" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.parentElement).toBe(document.body);
    expect(screen.getByText("Modal gövdesi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kaydet" })).toBeInTheDocument();
  });

  it("closes on close button click, backdrop click, and Escape key", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <Modal open={true} title="Kapanabilir" onClose={onClose}>
        İçerik
      </Modal>
    );

    await user.click(screen.getByRole("button", { name: "Kapat" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("blocks backdrop and Escape dismissal when closeOnBackdropClick is false", () => {
    const onClose = vi.fn();

    render(
      <Modal open={true} title="Kilitli Modal" closeOnBackdropClick={false} onClose={onClose}>
        İçerik
      </Modal>
    );

    fireEvent.click(screen.getByRole("dialog"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("supports imperative confirmation via ConfirmProvider and useConfirm", async () => {
    const user = userEvent.setup();

    function ConfirmHarness() {
      const confirm = useConfirm();
      const [result, setResult] = useState<string>("idle");
      return (
        <div>
          <button
            type="button"
            onClick={async () => {
              const ok = await confirm({
                title: "Kaydı sil?",
                description: "Bu işlem geri alınamaz.",
                confirmLabel: "Sil",
                cancelLabel: "İptal",
                danger: true
              });
              setResult(ok ? "confirmed" : "cancelled");
            }}
          >
            Tetikle
          </button>
          <span data-testid="result">{result}</span>
        </div>
      );
    }

    render(
      <ConfirmProvider>
        <ConfirmHarness />
      </ConfirmProvider>
    );

    await user.click(screen.getByRole("button", { name: "Tetikle" }));
    expect(screen.getByRole("dialog", { name: "Kaydı sil?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sil" }));
    await waitFor(() => expect(screen.getByTestId("result")).toHaveTextContent("confirmed"));

    await user.click(screen.getByRole("button", { name: "Tetikle" }));
    await user.click(screen.getByRole("button", { name: "İptal" }));
    await waitFor(() => expect(screen.getByTestId("result")).toHaveTextContent("cancelled"));
  });
});
