import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette, type CommandItem } from "../src/index";

function createItems(spies: Record<string, () => void>): CommandItem[] {
  return [
    {
      id: "farsca",
      label: "Farsça Stüdyosu",
      description: "Dil öğrenme hub'ı",
      group: "Uygulamalar",
      keywords: ["persian", "kelime"],
      onSelect: spies.farsca
    },
    {
      id: "gym",
      label: "Spor Stüdyosu",
      description: "Antrenman takibi",
      group: "Uygulamalar",
      keywords: ["fitness"],
      onSelect: spies.gym
    },
    {
      id: "theme",
      label: "İleri Tema Ayarı",
      description: "Koyu / Açık mod",
      group: "Sistem",
      shortcut: "Alt+T",
      onSelect: spies.theme
    }
  ];
}

describe("CommandPalette", () => {
  it("renders grouped commands in a portal and filters with Turkish-aware matching", async () => {
    const user = userEvent.setup();
    const spies = { farsca: vi.fn(), gym: vi.fn(), theme: vi.fn() };
    const onClose = vi.fn();

    render(<CommandPalette open={true} onClose={onClose} items={createItems(spies)} />);

    const dialog = screen.getByRole("dialog", { name: "Komut Paleti" });
    expect(dialog.parentElement).toBe(document.body);
    expect(screen.getAllByRole("option")).toHaveLength(3);

    const input = screen.getByPlaceholderText("Uygulama, sayfa veya komut ara...");
    await user.type(input, "ileri");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByText("İleri Tema Ayarı")).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "eşleşmeyen-komut");
    expect(screen.getByText("Eşleşen komut bulunamadı.")).toBeInTheDocument();
  });

  it("navigates with ArrowDown/ArrowUp, executes active item on Enter, and closes on Escape", () => {
    const spies = { farsca: vi.fn(), gym: vi.fn(), theme: vi.fn() };
    const onClose = vi.fn();

    render(<CommandPalette open={true} onClose={onClose} items={createItems(spies)} />);

    const options = screen.getAllByRole("option");
    expect(options[0]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[1]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(screen.getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");

    // Wrap around from first to last
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(screen.getAllByRole("option")[2]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(window, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(spies.theme).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("executes item and closes when clicked directly", async () => {
    const user = userEvent.setup();
    const spies = { farsca: vi.fn(), gym: vi.fn(), theme: vi.fn() };
    const onClose = vi.fn();

    render(<CommandPalette open={true} onClose={onClose} items={createItems(spies)} />);

    await user.click(screen.getByText("Spor Stüdyosu"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(spies.gym).toHaveBeenCalledTimes(1);
  });
});
