import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Tooltip } from "../src/index";

describe("Tooltip", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens in a portal after delayMs on hover and wires aria-describedby", () => {
    vi.useFakeTimers();

    render(
      <Tooltip content="Hızlı Arama" shortcut={["Ctrl", "K"]} delayMs={150}>
        <button type="button">Ara</button>
      </Tooltip>
    );

    const trigger = screen.getByRole("button", { name: "Ara" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    fireEvent.mouseEnter(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.parentElement).toBe(document.body);
    expect(tooltip).toHaveTextContent("Hızlı Arama");
    expect(tooltip).toHaveTextContent("Ctrl");
    expect(tooltip).toHaveTextContent("K");
    expect(trigger).toHaveAttribute("aria-describedby", tooltip.id);

    fireEvent.mouseLeave(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("opens on focus and closes on Escape or blur", () => {
    render(
      <Tooltip content="Klavye İpucu" delayMs={0}>
        <button type="button">Odaklan</button>
      </Tooltip>
    );

    const trigger = screen.getByRole("button", { name: "Odaklan" });
    fireEvent.focus(trigger);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Klavye İpucu");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    fireEvent.focus(trigger);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.blur(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("does not open when disabled", () => {
    render(
      <Tooltip content="Görünmez" delayMs={0} disabled={true}>
        <button type="button">Pasif</button>
      </Tooltip>
    );

    fireEvent.mouseEnter(screen.getByRole("button", { name: "Pasif" }));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
