import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DropdownMenu, type DropdownMenuSection } from "./DropdownMenu.js";
import { EmptyState } from "./EmptyState.js";
import { Input } from "./Form.js";
import { CheckIcon, CloseIcon, MinusIcon, SearchIcon } from "./icons.js";

export type SortDirection = "asc" | "desc";
export type TableDensity = "compact" | "normal" | "comfortable";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "center" | "right";
  width?: string;
  sortable?: boolean;
  /** Whether this column can be hidden via the "Sütunlar" menu. Default: true. */
  hideable?: boolean;
  /** Start hidden by default. */
  defaultHidden?: boolean;
  /** Custom value extractor used for sorting & CSV export. */
  sortValue?: (row: T) => string | number;
  /** Custom cell renderer. Defaults to reading `row[key]`. */
  render?: (row: T) => ReactNode;
}

export interface DataTableFilterOption<T> {
  id: string;
  label: string;
  predicate: (row: T) => boolean;
}

export interface DataTableToggleOption {
  value: string;
  label: string;
  count?: number;
}

export interface DataTableToggleConfig {
  value: string;
  options: DataTableToggleOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
}

export type DataTableActionVariant = "primary" | "secondary" | "danger";

export interface DataTableToolbarAction<T> {
  id: string;
  label: string | ((filteredRows: T[]) => string);
  variant?: DataTableActionVariant;
  icon?: ReactNode;
  rightIcon?: ReactNode;
  disabled?: boolean | ((filteredRows: T[]) => boolean);
  onClick: (filteredRows: T[]) => void;
}

export interface DataTableBulkAction<T> {
  label: string | ((selectedRows: T[]) => string);
  variant?: DataTableActionVariant;
  icon?: ReactNode;
  rightIcon?: ReactNode;
  disabled?: boolean | ((selectedRows: T[]) => boolean);
  onClick: (selectedRows: T[], clearSelection: () => void) => void;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  /** Quick filter chips displayed in the toolbar (e.g. All / Learned / Review). */
  filters?: DataTableFilterOption<T>[];
  /** Compact segmented toggle rendered directly in the TOP toolbar right (e.g. All / Struggled). */
  toggle?: DataTableToggleConfig;
  /** Standard declarative action buttons rendered in TOP toolbar right. */
  toolbarActions?: DataTableToolbarAction<T>[];
  /** Enable row checkbox selection + bulk actions bar. */
  selectable?: boolean;
  /** Standard declarative primary/normal action rendered on the far right of the selection bar (to the right of the danger Clear button). */
  bulkAction?: DataTableBulkAction<T>;
  /** Legacy custom bulk actions renderer (kept for backwards compatibility). */
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => ReactNode;
  /** Show column visibility toggle popover. */
  columnToggle?: boolean;
  /** Show density switcher (Kompakt / Normal / Rahat). */
  densityToggle?: boolean;
  defaultDensity?: TableDensity;
  /** Enable 1-click CSV export of filtered/sorted rows. */
  exportFilename?: string;
  /** Enable BOTTOM pagination with page size selector. */
  paginated?: boolean;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
  /** Optional expandable row detail renderer. */
  renderExpandedRow?: (row: T) => ReactNode;
  /** Optional per-row action buttons column on the right. */
  renderRowActions?: (row: T) => ReactNode;
  /** Legacy custom slot on the right of the toolbar (prefer `toolbarActions` + `toggle`). */
  toolbarRight?: ReactNode | ((filteredRows: T[]) => ReactNode);
  onRowClick?: (row: T) => void;
  compact?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  className?: string;
}

function SortIcon({ direction }: { direction: SortDirection | null }) {
  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      width="13"
      height="13"
      className="ui-table-sort-svg"
      aria-hidden="true"
    >
      <path
        d="M4.2 5.4L7 2.6l2.8 2.8"
        className={direction === "asc" ? "is-active" : "is-muted"}
      />
      <path
        d="M4.2 8.6L7 11.4l2.8-2.8"
        className={direction === "desc" ? "is-active" : "is-muted"}
      />
    </svg>
  );
}

function resolveBtnVariantClass(variant?: "primary" | "secondary" | "danger" | "ghost"): string {
  const v = variant ?? "primary";
  return v === "primary" ? "ui-btn-accent" : `ui-btn-${v}`;
}

function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? "" : String(value);
  // Prevent CSV formula injection in Excel/Sheets
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Full-featured, strictly-typed, zero-shadow DataTable:
 * - Multi-state column sorting with crisp SVG chevrons
 * - Live search & quick filter chips
 * - Row multi-selection with bulk action bar
 * - Expandable detail rows
 * - Column visibility popover
 * - Density switcher (Kompakt / Normal / Rahat)
 * - Pagination with configurable page size
 * - 1-click UTF-8 CSV export
 * - Integrated EmptyState fallback
 */
export function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  rowKey,
  searchable = false,
  searchPlaceholder = "Tabloda ara...",
  searchFilter,
  filters,
  toggle,
  toolbarActions,
  selectable = false,
  bulkAction,
  bulkActions,
  columnToggle = false,
  densityToggle = false,
  defaultDensity,
  exportFilename,
  paginated = false,
  defaultPageSize = 10,
  pageSizeOptions = [5, 10, 25, 50],
  renderExpandedRow,
  renderRowActions,
  toolbarRight,
  onRowClick,
  compact = false,
  emptyTitle = "Kayıt bulunamadı",
  emptyDescription = "Henüz görüntülenecek veri yok.",
  emptyAction,
  className = ""
}: DataTableProps<T>) {
  const [query, setQuery] = useState("");
  const [activeFilterId, setActiveFilterId] = useState<string>("__all__");
  const [sort, setSort] = useState<{ key: string; dir: SortDirection } | null>(null);
  const [density, setDensity] = useState<TableDensity>(
    defaultDensity ?? (compact ? "compact" : "normal")
  );
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key))
  );
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [pageSizeDraft, setPageSizeDraft] = useState(String(defaultPageSize));

  useEffect(() => {
    setPageSizeDraft(String(pageSize));
  }, [pageSize]);

  function commitCustomPageSize() {
    const parsed = Number.parseInt(pageSizeDraft.trim(), 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      const clamped = Math.min(500, Math.max(1, parsed));
      setPageSize(clamped);
      setPageSizeDraft(String(clamped));
    } else {
      setPageSizeDraft(String(pageSize));
    }
  }

  const colMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!colMenuOpen) return;
    function handleOutside(e: PointerEvent) {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
    }
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [colMenuOpen]);

  const visibleColumns = useMemo(
    () => columns.filter((col) => !hiddenCols.has(col.key)),
    [columns, hiddenCols]
  );

  // Filter by quick chip + search query
  const filteredData = useMemo(() => {
    let list = data;

    if (filters && activeFilterId !== "__all__") {
      const f = filters.find((item) => item.id === activeFilterId);
      if (f) list = list.filter(f.predicate);
    }

    const q = query.trim().toLocaleLowerCase("tr-TR");
    if (!q) return list;

    if (searchFilter) {
      return list.filter((row) => searchFilter(row, q));
    }

    return list.filter((row) =>
      columns.some((col) => {
        const val = col.sortValue ? col.sortValue(row) : row[col.key];
        return val !== null && val !== undefined && String(val).toLocaleLowerCase("tr-TR").includes(q);
      })
    );
  }, [data, filters, activeFilterId, query, searchFilter, columns]);

  // Sort filtered rows
  const sortedData = useMemo(() => {
    if (!sort) return filteredData;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return filteredData;

    const getVal = (row: T): string | number => {
      if (col.sortValue) return col.sortValue(row);
      const raw = row[col.key];
      if (typeof raw === "number") return raw;
      return raw !== null && raw !== undefined ? String(raw) : "";
    };

    return [...filteredData].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      let cmp = 0;
      if (typeof va === "number" && typeof vb === "number") {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), "tr", { numeric: true });
      }
      return sort.dir === "asc" ? cmp : -cmp;
    });
  }, [filteredData, sort, columns]);

  // Reset to page 1 when filters/search/pageSize change
  const totalPages = paginated ? Math.max(1, Math.ceil(sortedData.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [query, activeFilterId, pageSize]);

  const displayedData = useMemo(() => {
    if (!paginated) return sortedData;
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [paginated, sortedData, safePage, pageSize]);

  // Keep selectedKeys pruned to existing rows
  const selectedRows = useMemo(() => {
    if (!selectable || selectedKeys.size === 0) return [];
    return data.filter((row, idx) => selectedKeys.has(rowKey(row, idx)));
  }, [selectable, selectedKeys, data, rowKey]);

  const displayedKeys = useMemo(
    () => displayedData.map((row, idx) => rowKey(row, idx)),
    [displayedData, rowKey]
  );

  const allDisplayedSelected =
    displayedKeys.length > 0 && displayedKeys.every((k) => selectedKeys.has(k));
  const someDisplayedSelected =
    !allDisplayedSelected && displayedKeys.some((k) => selectedKeys.has(k));

  function toggleSelectAllDisplayed() {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allDisplayedSelected) {
        for (const k of displayedKeys) next.delete(k);
      } else {
        for (const k of displayedKeys) next.add(k);
      }
      return next;
    });
  }

  function toggleSelectRow(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleExpandRow(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSort(key: string) {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  }

  function toggleColumnVisibility(key: string) {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (columns.length - next.size > 1) {
        next.add(key);
      }
      return next;
    });
  }

  function handleExportCsv() {
    if (!exportFilename) return;
    const headers = visibleColumns.map((c) => escapeCsvCell(c.header)).join(",");
    const lines = sortedData.map((row) =>
      visibleColumns
        .map((c) => escapeCsvCell(c.sortValue ? c.sortValue(row) : row[c.key]))
        .join(",")
    );
    const csv = `\uFEFF${[headers, ...lines].join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename.endsWith(".csv") ? exportFilename : `${exportFilename}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const clearSelection = () => setSelectedKeys(new Set());

  const isSelectionActive = selectable && selectedRows.length > 0;

  const activeFilter = useMemo(
    () =>
      filters && activeFilterId !== "__all__"
        ? filters.find((f) => f.id === activeFilterId) ?? null
        : null,
    [filters, activeFilterId]
  );

  const filterMenuSections = useMemo<DropdownMenuSection[]>(() => {
    if (!filters || filters.length === 0) return [];
    return [
      {
        id: "filter-options",
        label: "FİLTRELE",
        items: [
          {
            id: "__all__",
            label: "Tümü",
            shortcut: String(data.length),
            active: activeFilterId === "__all__",
            onSelect: () => setActiveFilterId("__all__")
          },
          ...filters.map((f) => ({
            id: f.id,
            label: f.label,
            shortcut: String(data.filter(f.predicate).length),
            active: activeFilterId === f.id,
            onSelect: () => setActiveFilterId(f.id)
          }))
        ]
      }
    ];
  }, [filters, data, activeFilterId]);

  const showToolbar =
    isSelectionActive ||
    searchable ||
    Boolean(filters && filters.length > 0) ||
    Boolean(toggle && toggle.options.length > 0) ||
    Boolean(toolbarActions && toolbarActions.length > 0) ||
    columnToggle ||
    densityToggle ||
    Boolean(exportFilename) ||
    Boolean(toolbarRight);

  const extraColCount =
    (selectable ? 1 : 0) + (renderExpandedRow ? 1 : 0) + (renderRowActions ? 1 : 0);

  return (
    <div className={`ui-table-root is-density-${density} ${className}`.trim()}>
      {/* TOP: Search (left) + Standard Controls (right), or Selection Bar when rows are selected */}
      {showToolbar && (
        <div
          className={`ui-table-toolbar ${isSelectionActive ? "is-selecting" : ""}`}
          role={isSelectionActive ? "region" : undefined}
          aria-label={isSelectionActive ? "Toplu işlemler" : undefined}
        >
          {isSelectionActive ? (
            <>
              <span className="ui-table-bulk-count">
                <span className="ui-table-bulk-pill">{selectedRows.length}</span>
                <span>kayıt seçildi</span>
              </span>
              <div className="ui-table-bulk-actions">
                <button
                  type="button"
                  className="ui-btn ui-btn-danger ui-btn-sm"
                  onClick={clearSelection}
                >
                  Seçimi Temizle
                </button>
                {bulkAction ? (
                  <button
                    type="button"
                    className={`ui-btn ${resolveBtnVariantClass(bulkAction.variant)} ui-btn-sm`}
                    disabled={
                      typeof bulkAction.disabled === "function"
                        ? bulkAction.disabled(selectedRows)
                        : bulkAction.disabled
                    }
                    onClick={() => bulkAction.onClick(selectedRows, clearSelection)}
                  >
                    {bulkAction.icon}
                    <span>
                      {typeof bulkAction.label === "function"
                        ? bulkAction.label(selectedRows)
                        : bulkAction.label}
                    </span>
                    {bulkAction.rightIcon}
                  </button>
                ) : (
                  bulkActions?.(selectedRows, clearSelection)
                )}
              </div>
            </>
          ) : (
            <>
              <div className="ui-table-toolbar-left">
                {searchable && (
                  <div className="ui-table-search">
                    <Input
                      size="sm"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={searchPlaceholder}
                      aria-label={searchPlaceholder}
                      leftAddon={<SearchIcon size={14} />}
                      rightAddon={
                        query ? (
                          <button
                            type="button"
                            className="ui-select-clear"
                            onClick={() => setQuery("")}
                            aria-label="Aramayı temizle"
                          >
                            <CloseIcon size={11} />
                          </button>
                        ) : undefined
                      }
                    />
                  </div>
                )}
              </div>

              <div className="ui-table-toolbar-right">
                {toggle && toggle.options.length > 0 && (
                  <div
                    className="ui-table-toggle"
                    role="tablist"
                    aria-label={toggle.ariaLabel || "Görünüm filtresi"}
                  >
                    {toggle.options.map((opt) => {
                      const active = opt.value === toggle.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          className={`ui-table-toggle-btn${active ? " is-active" : ""}`}
                          onClick={() => toggle.onChange(opt.value)}
                        >
                          <span>{opt.label}</span>
                          {typeof opt.count === "number" && (
                            <span className="ui-table-toggle-count">{opt.count}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
                {filters && filters.length > 0 && (
                  <div className="ui-table-filter-wrap">
                    <DropdownMenu
                      align="right"
                      minWidth={190}
                      sections={filterMenuSections}
                      trigger={(open) => (
                        <button
                          type="button"
                          className={`ui-btn ui-btn-secondary ui-btn-sm ui-table-filter-btn ${activeFilter ? "is-filtered" : ""} ${open ? "is-open" : ""}`}
                          aria-expanded={open}
                        >
                          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" width="13" height="13" aria-hidden="true">
                            <path d="M2.8 4.2h12.4L10.6 9.6v4.1l-3.2 1.3V9.6L2.8 4.2z" strokeLinejoin="round" />
                          </svg>
                          <span>{activeFilter ? activeFilter.label : "Filtre"}</span>
                        </button>
                      )}
                    />
                    {activeFilter && (
                      <button
                        type="button"
                        className="ui-select-clear ui-table-filter-clear"
                        aria-label="Filtreyi temizle"
                        onClick={() => setActiveFilterId("__all__")}
                      >
                        <CloseIcon size={11} />
                      </button>
                    )}
                  </div>
                )}

                {densityToggle && (
                  <button
                    type="button"
                    className="ui-btn ui-btn-secondary ui-btn-sm"
                    onClick={() =>
                      setDensity((d) =>
                        d === "compact" ? "normal" : d === "normal" ? "comfortable" : "compact"
                      )
                    }
                  >
                    {density === "compact" ? "Kompakt" : density === "normal" ? "Normal" : "Rahat"}
                  </button>
                )}

                {columnToggle && (
                  <div ref={colMenuRef} className="ui-table-colmenu-wrap">
                    <button
                      type="button"
                      className="ui-btn ui-btn-secondary ui-btn-sm"
                      aria-expanded={colMenuOpen}
                      onClick={() => setColMenuOpen((o) => !o)}
                    >
                      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" width="13" height="13" aria-hidden="true">
                        <rect x="2.5" y="3" width="13" height="12" rx="1.8" />
                        <path d="M7 3v12M11.5 3v12" />
                      </svg>
                      <span>Sütunlar</span>
                    </button>

                    {colMenuOpen && (
                      <div className="panel ui-table-colmenu" role="menu">
                        {columns
                          .filter((c) => c.hideable !== false)
                          .map((col) => {
                            const visible = !hiddenCols.has(col.key);
                            return (
                              <button
                                key={col.key}
                                type="button"
                                role="menuitemcheckbox"
                                aria-checked={visible}
                                className="ui-table-colmenu-item"
                                onClick={() => toggleColumnVisibility(col.key)}
                              >
                                <span className={`ui-check-box ${visible ? "is-checked" : ""}`} aria-hidden="true">
                                  {visible ? <CheckIcon size={11} /> : null}
                                </span>
                                <span>{col.header}</span>
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {exportFilename && (
                  <button
                    type="button"
                    className="ui-btn ui-btn-secondary ui-btn-sm"
                    disabled={sortedData.length === 0}
                    onClick={handleExportCsv}
                  >
                    <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" width="13" height="13" aria-hidden="true">
                      <path d="M9 3v8.5M5.8 8.5L9 11.7l3.2-3.2M3.5 14h11" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>CSV</span>
                  </button>
                )}

                {toolbarActions &&
                  toolbarActions.map((act) => {
                    const isDisabled =
                      typeof act.disabled === "function" ? act.disabled(sortedData) : act.disabled;
                    const text =
                      typeof act.label === "function" ? act.label(sortedData) : act.label;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        className={`ui-btn ${resolveBtnVariantClass(act.variant)} ui-btn-sm`}
                        disabled={isDisabled}
                        onClick={() => act.onClick(sortedData)}
                      >
                        {act.icon}
                        <span>{text}</span>
                        {act.rightIcon}
                      </button>
                    );
                  })}

                {typeof toolbarRight === "function" ? toolbarRight(sortedData) : toolbarRight}
              </div>
            </>
          )}
        </div>
      )}

      {/* MIDDLE: Table Body or EmptyState */}
      {displayedData.length === 0 ? (
        <EmptyState
          compact
          title={query || activeFilterId !== "__all__" ? "Eşleşen sonuç yok" : emptyTitle}
          description={
            query
              ? `"${query}" aramasıyla eşleşen bir kayıt bulunamadı.`
              : activeFilterId !== "__all__"
                ? "Seçili filtreye uyan kayıt bulunmuyor."
                : emptyDescription
          }
          action={
            query || activeFilterId !== "__all__" ? (
              <button
                type="button"
                className="ui-btn ui-btn-secondary ui-btn-sm"
                onClick={() => {
                  setQuery("");
                  setActiveFilterId("__all__");
                }}
              >
                Filtreleri Temizle
              </button>
            ) : (
              emptyAction
            )
          }
        />
      ) : (
        <div className="ui-table-scroll">
          <table className="ui-table">
            <thead>
              <tr>
                {renderExpandedRow && <th className="ui-table-expand-col" aria-label="Detay" />}
                {selectable && (
                  <th className="ui-table-check-col">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={someDisplayedSelected ? "mixed" : allDisplayedSelected}
                      aria-label="Tümünü seç"
                      className={`ui-check-box ui-table-checkbox ${allDisplayedSelected || someDisplayedSelected ? "is-checked" : ""}`}
                      onClick={toggleSelectAllDisplayed}
                    >
                      {allDisplayedSelected ? (
                        <CheckIcon size={11} />
                      ) : someDisplayedSelected ? (
                        <MinusIcon size={11} />
                      ) : null}
                    </button>
                  </th>
                )}
                {visibleColumns.map((col) => {
                  const isSorted = sort?.key === col.key;
                  const alignClass = col.align ? `is-align-${col.align}` : "";
                  return (
                    <th
                      key={col.key}
                      style={col.width ? { width: col.width } : undefined}
                      className={alignClass}
                      aria-sort={
                        isSorted
                          ? sort.dir === "asc"
                            ? "ascending"
                            : "descending"
                          : col.sortable
                            ? "none"
                            : undefined
                      }
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          className={`ui-table-sort-btn ${isSorted ? "is-sorted" : ""}`}
                          onClick={() => toggleSort(col.key)}
                        >
                          <span>{col.header}</span>
                          <SortIcon direction={isSorted ? sort.dir : null} />
                        </button>
                      ) : (
                        <span>{col.header}</span>
                      )}
                    </th>
                  );
                })}
                {renderRowActions && <th className="is-align-right">İşlem</th>}
              </tr>
            </thead>
            <tbody>
              {displayedData.map((row, index) => {
                const key = rowKey(row, index);
                const isSelected = selectedKeys.has(key);
                const isExpanded = expandedKeys.has(key);

                return (
                  <Fragment key={key}>
                    <tr
                      className={[
                        onRowClick ? "is-clickable" : "",
                        isSelected ? "is-selected" : ""
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                    >
                      {renderExpandedRow && (
                        <td
                          className="ui-table-expand-col"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className={`ui-table-expand-btn ${isExpanded ? "is-open" : ""}`}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? "Detayı gizle" : "Detayı aç"}
                            onClick={() => toggleExpandRow(key)}
                          >
                            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" width="13" height="13" aria-hidden="true">
                              <path d="M6 4.2L10 8l-4 3.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>
                        </td>
                      )}

                      {selectable && (
                        <td
                          className="ui-table-check-col"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            aria-label="Satırı seç"
                            className={`ui-check-box ui-table-checkbox ${isSelected ? "is-checked" : ""}`}
                            onClick={() => toggleSelectRow(key)}
                          >
                            {isSelected ? <CheckIcon size={11} /> : null}
                          </button>
                        </td>
                      )}

                      {visibleColumns.map((col) => {
                        const alignClass = col.align ? `is-align-${col.align}` : "";
                        const cellContent = col.render
                          ? col.render(row)
                          : (row[col.key] as ReactNode);
                        return (
                          <td key={col.key} className={alignClass}>
                            {cellContent}
                          </td>
                        );
                      })}

                      {renderRowActions && (
                        <td
                          className="is-align-right ui-table-actions-cell"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {renderRowActions(row)}
                        </td>
                      )}
                    </tr>

                    {renderExpandedRow && isExpanded && (
                      <tr className="ui-table-expanded-row">
                        <td colSpan={visibleColumns.length + extraColCount}>
                          <div className="ui-table-expanded-body">{renderExpandedRow(row)}</div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Bar */}
      {paginated && sortedData.length > 0 && (
        <div className="ui-table-pagination">
          <div className="ui-table-page-size">
            <span>Sayfa başı:</span>
            <div className="ui-table-pagesize-control">
              <input
                type="text"
                inputMode="numeric"
                aria-label="Sayfa başı kayıt sayısı"
                className="ui-table-pagesize-input"
                value={pageSizeDraft}
                onChange={(e) => setPageSizeDraft(e.target.value.replace(/\D/g, "").slice(0, 3))}
                onBlur={commitCustomPageSize}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitCustomPageSize();
                    e.currentTarget.blur();
                  }
                }}
              />
              <DropdownMenu
                direction="up"
                align="left"
                minWidth={110}
                sections={[
                  {
                    id: "page-sizes",
                    label: "HAZIR SEÇİM",
                    items: pageSizeOptions.map((size) => ({
                      id: String(size),
                      label: `${size} kayıt`,
                      active: pageSize === size,
                      onSelect: () => setPageSize(size)
                    }))
                  }
                ]}
                trigger={(open) => (
                  <button
                    type="button"
                    className={`ui-table-pagesize-drop ${open ? "is-open" : ""}`}
                    aria-label="Hazır sayfa boyutu seç"
                    aria-expanded={open}
                  >
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" width="12" height="12" aria-hidden="true">
                      <path d="M4.5 6.2L8 9.8l3.5-3.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                )}
              />
            </div>
          </div>

          <div className="ui-table-page-nav">
            <span className="ui-table-count">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedData.length)} /{" "}
              {sortedData.length}
            </span>
            <button
              type="button"
              className="ui-table-page-btn"
              disabled={safePage <= 1}
              aria-label="Önceki sayfa"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" width="13" height="13" aria-hidden="true">
                <path d="M10 4.2L6 8l4 3.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span className="ui-table-page-indicator">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              className="ui-table-page-btn"
              disabled={safePage >= totalPages}
              aria-label="Sonraki sayfa"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" width="13" height="13" aria-hidden="true">
                <path d="M6 4.2L10 8l-4 3.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
