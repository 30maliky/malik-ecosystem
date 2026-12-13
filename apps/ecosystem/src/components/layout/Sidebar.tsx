import { type RefObject, useMemo } from "react";
import { Home, Keyboard, LayoutGrid, Settings } from "lucide-react";
import {
  Button,
  DropdownMenu,
  EmptyState,
  Input,
  ScrollArea,
  Tooltip,
  type DropdownMenuSection
} from "@malik/ui";
import { isAppDisabledOnRuntime } from "../../core/registry";
import { formatShortcutLabel, useShortcuts } from "../../core/shortcuts";
import type { EcosystemAppDefinition, EcosystemNavSection } from "../../core/types";
import type { ClientRuntime } from "../../lib/runtime";

interface SidebarProps {
  app: EcosystemAppDefinition;
  navSections?: EcosystemNavSection[];
  allApps: EcosystemAppDefinition[];
  activeRoute: string;
  onSelectApp: (appId: string) => void;
  onSelectRoute: (route: string) => void;
  onCloseMobile?: () => void;
  onBackToHub: () => void;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
  customBottom?: React.ReactNode;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (sectionId: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  runtime: ClientRuntime;
}

/**
 * Dynamic, app-agnostic three-zone vertical Sidebar (top / middle / bottom).
 * Automatically renders whatever navSections and icons the active EcosystemApp defines.
 */
export function Sidebar({
  app,
  navSections,
  allApps,
  activeRoute,
  onSelectApp,
  onSelectRoute,
  onCloseMobile,
  onBackToHub,
  onOpenShortcuts,
  onOpenSettings,
  customBottom,
  collapsedSections,
  onToggleSection,
  searchQuery,
  onSearchChange,
  searchInputRef,
  runtime
}: SidebarProps) {
  const shortcuts = useShortcuts();

  const switcherSections = useMemo<DropdownMenuSection[]>(() => {
    const ecosystemItems: DropdownMenuSection["items"] = [
      {
        id: "hub",
        label: "Ekosistem Ana Ekranı",
        shortcut: runtime.kind !== "mobile" ? formatShortcutLabel(shortcuts.goHub) : undefined,
        icon: <Home size={15} strokeWidth={1.75} aria-hidden="true" />,
        onSelect: onBackToHub
      },
      {
        id: "ui-kit",
        label: "UI Kit",
        shortcut: runtime.kind !== "mobile" ? formatShortcutLabel(shortcuts.openUiKit) : undefined,
        icon: <LayoutGrid size={15} strokeWidth={1.75} aria-hidden="true" />,
        onSelect: () => onSelectApp("ui-kit")
      },
      {
        id: "settings",
        label: "Ayarlar & Veritabanı",
        shortcut: runtime.kind !== "mobile" ? formatShortcutLabel(shortcuts.openSettings) : undefined,
        icon: <Settings size={15} strokeWidth={1.75} aria-hidden="true" />,
        onSelect: onOpenSettings
      }
    ];

    if (runtime.kind !== "mobile") {
      ecosystemItems.push({
        id: "shortcuts",
        label: "Klavye Kısayolları",
        shortcut: formatShortcutLabel(shortcuts.openShortcuts),
        icon: <Keyboard size={15} strokeWidth={1.75} aria-hidden="true" />,
        onSelect: onOpenShortcuts
      });
    }

    const hubApps = allApps.filter((item) => !item.hiddenFromHub);
    const pageApps = hubApps.filter((item) => item.kind !== "tool");
    const toolApps = hubApps.filter((item) => item.kind === "tool");

    const sectionsList: DropdownMenuSection[] = [
      {
        id: "apps",
        label: "Uygulamalar",
        items: pageApps.map((item) => {
          const idx = hubApps.findIndex((h) => h.id === item.id);
          const disabled = isAppDisabledOnRuntime(item, runtime);
          return {
            id: item.id,
            label: disabled ? `${item.name} (Masaüstü)` : item.name,
            icon: item.icon,
            active: item.id === app.id,
            disabled,
            shortcut: !disabled && idx >= 0 && idx < 9 && runtime.kind !== "mobile" ? `Alt+${idx + 1}` : undefined,
            onSelect: () => {
              if (!disabled && item.id !== app.id) onSelectApp(item.id);
            }
          };
        })
      }
    ];

    if (toolApps.length > 0) {
      sectionsList.push({
        id: "tools",
        label: "Araçlar & Kod",
        items: toolApps.map((item) => {
          const idx = hubApps.findIndex((h) => h.id === item.id);
          const disabled = isAppDisabledOnRuntime(item, runtime);
          return {
            id: item.id,
            label: disabled ? `${item.name} (Masaüstü)` : item.name,
            icon: item.icon,
            disabled,
            shortcut: !disabled && idx >= 0 && idx < 9 && runtime.kind !== "mobile" ? `Alt+${idx + 1}` : undefined,
            onSelect: () => {
              if (!disabled) onSelectApp(item.id);
            }
          };
        })
      });
    }

    sectionsList.push({
      id: "ecosystem",
      label: "Ekosistem",
      items: ecosystemItems
    });

    return sectionsList;
  }, [allApps, app.id, onSelectApp, onBackToHub, onOpenSettings, onOpenShortcuts, runtime.kind, shortcuts]);

  const sections = navSections ?? app.navSections;

  const filteredSections = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return sections;

    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.label.toLowerCase().includes(query) ||
            item.description.toLowerCase().includes(query)
        )
      }))
      .filter((section) => section.items.length > 0);
  }, [sections, searchQuery]);

  return (
    <aside className="sidebar" aria-label={`${app.name} menüsü`}>
      {/* TOP (54px) — Shared @malik/ui DropdownMenu App Switcher */}
      <DropdownMenu
        align="stretch"
        backdrop
        className="sidebar-switcher-root"
        sections={switcherSections}
        trigger={(open) => (
          <div className={`panel sidebar-top brand-card ${open ? "is-open" : ""}`}>
            <button
              type="button"
              className="brand-switcher-trigger"
              aria-expanded={open}
              aria-haspopup="menu"
            >
              <div className="brand-app-icon" aria-hidden="true">
                {app.icon}
              </div>
              <div className="brand-text">
                <span className="brand-title">{app.name}</span>
                <span className="brand-subtitle">{app.subtitle ?? "Malik Ecosystem"}</span>
              </div>
            </button>

            {onCloseMobile && (
              <button
                type="button"
                className="icon-btn sidebar-mobile-close"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseMobile();
                }}
                aria-label="Menüyü kapat"
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" width="13" height="13" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
        )}
      />

      {/* MIDDLE (Pinned Search + Overlay-Scrollable Navigation) */}
      <div className="panel sidebar-middle nav-panel">
        <div className="nav-search-header">
          <Input
            ref={searchInputRef}
            size="sm"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onSearchChange("");
                e.currentTarget.blur();
              }
            }}
            placeholder={app.searchPlaceholder ?? `${app.name} içinde ara...`}
            aria-label={app.searchPlaceholder ?? `${app.name} içinde ara`}
            leftAddon={
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="search-icon">
                <circle cx="9" cy="9" r="5.5" />
                <path d="M13.5 13.5L17 17" strokeLinecap="round" />
              </svg>
            }
            rightAddon={
              searchQuery ? (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => onSearchChange("")}
                  aria-label="Aramayı temizle"
                >
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" width="11" height="11" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                  </svg>
                </button>
              ) : runtime.kind !== "mobile" ? (
                <kbd className="kbd-hint sidebar-search-kbd">/</kbd>
              ) : undefined
            }
          />
        </div>

        <ScrollArea className="nav-scroll-body">
          <div className="nav-sections">
            {filteredSections.map((section) => {
              const isOpen = !collapsedSections[section.id];
              return (
                <div key={section.id} className="nav-section">
                  <button
                    type="button"
                    className="nav-group-header"
                    onClick={() => onToggleSection(section.id)}
                    aria-expanded={isOpen}
                  >
                    <span className="nav-group-label">{section.label}</span>
                    <span className="nav-group-meta">
                      {!isOpen && (
                        <span className="nav-group-collapsed-count">{section.items.length}</span>
                      )}
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        width="12"
                        height="12"
                        className={`nav-group-chevron ${isOpen ? "is-open" : ""}`}
                        aria-hidden="true"
                      >
                        <path d="M4.5 6.2L8 9.8l3.5-3.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  </button>

                  <div className={`nav-collapse ${isOpen ? "is-open" : ""}`}>
                    <div className="nav-collapse-inner">
                      <nav className="nav-list">
                        {section.items.map((item) => {
                          const isActive = activeRoute === item.id;
                          return (
                            <Tooltip
                              key={item.id}
                              content={item.description}
                              placement="right"
                              delayMs={420}
                            >
                              <button
                                type="button"
                                className={`nav-item ${isActive ? "active" : ""}`}
                                onClick={() => onSelectRoute(item.id)}
                                aria-current={isActive ? "page" : undefined}
                              >
                                <span className="nav-item-left">
                                  {item.icon}
                                  <span className="nav-item-label">{item.label}</span>
                                </span>
                              </button>
                            </Tooltip>
                          );
                        })}
                      </nav>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredSections.length === 0 && (
              <EmptyState
                compact
                icon={
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" width="18" height="18">
                    <circle cx="9" cy="9" r="5.5" />
                    <path d="M13.5 13.5L17 17" strokeLinecap="round" />
                  </svg>
                }
                title="Eşleşen sonuç yok"
                description={`"${searchQuery}" için menüde kayıt bulunamadı.`}
                action={
                  <Button variant="secondary" size="sm" onClick={() => onSearchChange("")}>
                    Aramayı temizle
                  </Button>
                }
              />
            )}
          </div>
        </ScrollArea>
      </div>

      {/* BOTTOM (54px — App-specific bottom slot or clean Ecosystem default) */}
      {customBottom ? (
        <div className="sidebar-bottom">{customBottom}</div>
      ) : (
        <div className="sidebar-bottom sidebar-bottom-actions">
          <Tooltip content="Ekosistem Ana Ekranı" shortcut={shortcuts.goHub} placement="top">
            <button
              type="button"
              className="panel sidebar-action-btn"
              onClick={onBackToHub}
              aria-label="Ekosisteme dön"
            >
              <Home size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Anasayfa</span>
            </button>
          </Tooltip>

          <Tooltip content="Ekosistem Ayarları & Veritabanı" shortcut={shortcuts.openSettings} placement="top">
            <button
              type="button"
              className="panel sidebar-action-btn"
              onClick={onOpenSettings}
              aria-label="Ayarlar"
            >
              <Settings size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Ayarlar</span>
            </button>
          </Tooltip>

          {runtime.kind !== "mobile" && (
            <Tooltip content="Klavye Kısayolları" shortcut={shortcuts.openShortcuts} placement="top">
              <button
                type="button"
                className="panel sidebar-action-btn sidebar-shortcuts-btn"
                onClick={onOpenShortcuts}
                aria-label="Klavye Kısayolları"
              >
              <Keyboard size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Kısayol</span>
              </button>
            </Tooltip>
          )}
        </div>
      )}
    </aside>
  );
}
