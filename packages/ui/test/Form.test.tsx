import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Form,
  FormField,
  Input,
  MultiSelect,
  Select,
  Switch,
  type SelectOption
} from "../src/index";

const OPTIONS: SelectOption[] = [
  { value: "tr", label: "Türkçe" },
  { value: "fa", label: "Farsça" },
  { value: "en", label: "İngilizce" }
];

describe("Form components (@malik/ui public exports)", () => {
  it("handles Form submission, FormField error/hint rendering, and Input typing", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <Form onSubmit={onSubmit}>
        <FormField label="Kullanıcı Adı" htmlFor="username" required error="Bu alan zorunludur">
          <Input id="username" hasError placeholder="malik" />
        </FormField>
        <button type="submit">Gönder</button>
      </Form>
    );

    const input = screen.getByLabelText(/Kullanıcı Adı/);
    expect(input.closest(".ui-input-wrap")).toHaveClass("has-error");
    expect(screen.getByRole("alert")).toHaveTextContent("Bu alan zorunludur");

    await user.type(input, "malik");
    expect(input).toHaveValue("malik");

    await user.click(screen.getByRole("button", { name: "Gönder" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("toggles Switch aria-checked state and respects disabled", async () => {
    const user = userEvent.setup();

    function SwitchHarness() {
      const [checked, setChecked] = useState(false);
      return <Switch checked={checked} onChange={setChecked} label="Otomatik Ses" />;
    }

    render(<SwitchHarness />);
    const toggle = screen.getByRole("switch");
    expect(toggle).toHaveAttribute("aria-checked", "false");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");

    const disabledChange = vi.fn();
    render(<Switch checked={false} onChange={disabledChange} label="Kilitli" disabled />);
    const switches = screen.getAllByRole("switch");
    expect(switches[1]).toBeDisabled();
    await user.click(switches[1]!);
    expect(disabledChange).not.toHaveBeenCalled();
  });

  it("opens Select menu in portal, supports search/keyboard selection, and closes on Escape", async () => {
    const user = userEvent.setup();

    function SelectHarness() {
      const [val, setVal] = useState("");
      return (
        <Select
          value={val}
          onChange={setVal}
          options={OPTIONS}
          placeholder="Dil seçin"
          searchable={true}
          clearable={true}
        />
      );
    }

    render(<SelectHarness />);
    const trigger = screen.getByRole("combobox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    const listbox = screen.getByRole("listbox");
    expect(listbox.parentElement).toBe(document.body);

    const searchInput = screen.getByPlaceholderText("Seçenek ara...");
    await user.type(searchInput, "Fars");
    await user.click(screen.getByRole("option", { name: /Farsça/ }));

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("Farsça");

    // Re-open with keyboard and close with Escape
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("supports MultiSelect portal selection and tag removal", async () => {
    const user = userEvent.setup();

    function MultiSelectHarness() {
      const [vals, setVals] = useState<string[]>([]);
      return (
        <MultiSelect
          values={vals}
          onChange={setVals}
          options={OPTIONS}
          placeholder="Dilleri seçin"
        />
      );
    }

    render(<MultiSelectHarness />);
    const trigger = screen.getByRole("combobox");
    await user.click(trigger);

    await user.click(screen.getByRole("option", { name: /Türkçe/ }));
    await user.click(screen.getByRole("option", { name: /Farsça/ }));

    expect(trigger).toHaveTextContent("Türkçe");
    expect(trigger).toHaveTextContent("Farsça");

    // Deselect Türkçe from open listbox
    await user.click(screen.getByRole("option", { name: /Türkçe/ }));
    expect(trigger).not.toHaveTextContent("Türkçe");
    expect(trigger).toHaveTextContent("Farsça");
  });
});
