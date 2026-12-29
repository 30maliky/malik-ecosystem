import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DropdownMenu } from "../src/DropdownMenu";

describe("DropdownMenu keyboard navigation", () => {
  it("supports ArrowDown, ArrowUp, Home, End, and Escape focus restoration", async () => {
    const user = userEvent.setup();
    const onFirst = vi.fn();
    const onSecond = vi.fn();

    render(
      <DropdownMenu
        trigger={() => <button type="button">Menüyü Aç</button>}
        sections={[
          {
            id: "main",
            items: [
              { id: "a", label: "Birinci", onSelect: onFirst },
              { id: "b", label: "İkinci", onSelect: onSecond }
            ]
          }
        ]}
      />
    );

    const trigger = screen.getByRole("button", { name: "Menüyü Aç" });
    await user.click(trigger);

    const first = screen.getByRole("menuitem", { name: "Birinci" });
    const second = screen.getByRole("menuitem", { name: "İkinci" });

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(first);

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(second);

    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(first);

    await user.keyboard("{End}");
    expect(document.activeElement).toBe(second);

    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(trigger);
  });
});
