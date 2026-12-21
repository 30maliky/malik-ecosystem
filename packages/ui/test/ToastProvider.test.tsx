import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "../src/index";

function ToastHarness() {
  const { toast, dismissAll } = useToast();
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          toast({
            title: "Kayıt Tamamlandı",
            description: "Bulut ile eşitlendi.",
            variant: "success",
            durationMs: 2000
          })
        }
      >
        Bildirim Göster
      </button>
      <button type="button" onClick={dismissAll}>
        Hepsini Kapat
      </button>
    </div>
  );
}

describe("ToastProvider", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("throws when useToast is called outside ToastProvider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<ToastHarness />)).toThrow("useToast must be used inside a <ToastProvider>");
    spy.mockRestore();
  });

  it("renders toast in polite live region and auto-dismisses after durationMs", () => {
    vi.useFakeTimers();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Bildirim Göster" }));

    const region = screen.getByRole("region", { name: "Bildirimler" });
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Kayıt Tamamlandı")).toBeInTheDocument();
    expect(screen.getByText("Bulut ile eşitlendi.")).toBeInTheDocument();

    // Auto-dismiss duration (2000ms) + exit animation (220ms)
    act(() => {
      vi.advanceTimersByTime(2300);
    });
    expect(screen.queryByText("Kayıt Tamamlandı")).not.toBeInTheDocument();
  });

  it("supports manual close button and dismissAll", () => {
    vi.useFakeTimers();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Bildirim Göster" }));
    expect(screen.getByText("Kayıt Tamamlandı")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bildirimi kapat" }));
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.queryByText("Kayıt Tamamlandı")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bildirim Göster" }));
    expect(screen.getByText("Kayıt Tamamlandı")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hepsini Kapat" }));
    expect(screen.queryByText("Kayıt Tamamlandı")).not.toBeInTheDocument();
  });
});
