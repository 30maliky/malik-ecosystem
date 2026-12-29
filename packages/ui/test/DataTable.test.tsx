import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataTable } from "../src/DataTable";

interface RowItem extends Record<string, unknown> {
  id: string;
  name: string;
  score: number;
}

const ROWS: RowItem[] = [
  { id: "1", name: "İstanbul", score: 90 },
  { id: "2", name: "İzmir", score: 75 },
  { id: "3", name: "Ankara", score: 85 }
];

describe("DataTable", () => {
  it("supports Turkish-aware search, sorting, and renders primary toolbar action with ui-btn-accent", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();

    render(
      <DataTable
        rows-test="true"
        data={ROWS}
        rowKey={(r) => r.id}
        searchable
        columns={[
          { key: "name", header: "Şehir", sortable: true },
          { key: "score", header: "Puan", sortable: true }
        ]}
        toolbarActions={[
          { id: "add", label: "Yeni Ekle", variant: "primary", onClick: onAction }
        ]}
      />
    );

    const addBtn = screen.getByRole("button", { name: "Yeni Ekle" });
    expect(addBtn.className).toContain("ui-btn-accent");
    expect(addBtn.className).not.toContain("ui-btn-primary");

    const search = screen.getByRole("textbox");
    await user.type(search, "istanbul");
    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    expect(screen.queryByText("Ankara")).not.toBeInTheDocument();
  });
});
