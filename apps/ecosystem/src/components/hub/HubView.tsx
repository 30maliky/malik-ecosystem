import { useEffect, useMemo, useState, type MouseEvent } from "react";
import {
  ArrowRight,
  ChevronDown,
  Keyboard,
  Monitor,
  Moon,
  Search,
  Sun
} from "lucide-react";
import type { ThemeMode } from "@malik/shared";
import { Badge, Tooltip } from "@malik/ui";
import { isAppDisabledOnRuntime } from "../../core/registry";
import { ecosystemServices } from "../../core/services";
import { formatShortcutLabel, useShortcuts } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";
import { getClientRuntime } from "../../lib/runtime";
import { HubTopStatus } from "./HubSystemBar";

interface HubViewProps {
  apps: EcosystemAppDefinition[];
  theme: ThemeMode;
  onSelectApp: (appId: string, routeId?: string) => void;
  onToggleTheme: (event: MouseEvent<HTMLButtonElement>) => void;
  onOpenShortcuts: () => void;
}

function openCommandPalette() {
  window.dispatchEvent(new CustomEvent("malik:open-command-palette"));
}

function handleCardMouseMove(event: MouseEvent<HTMLElement>) {
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  const px = (event.clientX - rect.left) / rect.width;
  const py = (event.clientY - rect.top) / rect.height;
  const rotateY = (px - 0.5) * 4; // subtle ±2deg
  const rotateX = (0.5 - py) * 3.6; // subtle ±1.8deg
  el.style.setProperty("--rx", `${rotateX.toFixed(2)}deg`);
  el.style.setProperty("--ry", `${rotateY.toFixed(2)}deg`);
  el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
  el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
}

function handleCardMouseLeave(event: MouseEvent<HTMLElement>) {
  const el = event.currentTarget;
  el.style.setProperty("--rx", "0deg");
  el.style.setProperty("--ry", "0deg");
}

function HubAppCard({
  app,
  shortcutLabel,
  disabled,
  onSelectApp
}: {
  app: EcosystemAppDefinition;
  shortcutLabel?: string;
  disabled: boolean;
  onSelectApp: (appId: string) => void;
}) {
  const toolStatus = app.useToolStatus ? app.useToolStatus() : undefined;

  return (
    <div className="hub-card-perspective">
      <button
        type="button"
        disabled={disabled}
        aria-disabled={disabled}
        className={`hub-card-3d${!disabled && toolStatus?.active ? " is-tool-active" : ""}${disabled ? " is-disabled" : ""}`}
        onClick={() => {
          if (!disabled) onSelectApp(app.id);
        }}
        onMouseMove={disabled ? undefined : handleCardMouseMove}
        onMouseLeave={disabled ? undefined : handleCardMouseLeave}
      >
        {!disabled && <span className="hub-card-sheen" aria-hidden="true" />}

        <div className="hub-card-top">
          <span className="hub-card-icon" aria-hidden="true">
            {app.icon}
          </span>
          <div className="hub-card-top-right">
            {disabled ? (
              <Badge variant="neutral">
                <Monitor size={11} strokeWidth={1.75} aria-hidden="true" />
                Masaüstü
              </Badge>
            ) : (
              <>
                {toolStatus?.active && toolStatus.label && (
                  <span className="hub-card-live-status">
                    <span className="hub-card-live-dot" aria-hidden="true" />
                    <span>{toolStatus.label}</span>
                  </span>
                )}
                {shortcutLabel && <kbd className="ui-tooltip-kbd">{shortcutLabel}</kbd>}
                <ArrowRight size={14} strokeWidth={1.75} className="hub-card-arrow" aria-hidden="true" />
              </>
            )}
          </div>
        </div>

        <div className="hub-card-copy">
          <div className="hub-card-title-row">
            <h2 className="hub-card-title">{app.name}</h2>
            {app.subtitle && <span className="hub-card-sub">{app.subtitle}</span>}
          </div>
          <p className="hub-card-desc">
            {disabled ? `${app.description} (Yalnızca Masaüstü istemcisinde aktif)` : app.description}
          </p>
        </div>
      </button>
    </div>
  );
}

/**
 * Full-width, zero-duplicate Ecosystem Hub:
 * - Minimal 54px Topbar (brand left, utility actions right)
 * - Full-width responsive 3D interactive App Launcher Grid (zero empty gaps, tactile 3D tilt + specular sheen)
 * - Single-line whisper status bar pinned cleanly at the bottom
 */
export function HubView({
  apps,
  theme,
  onSelectApp,
  onToggleTheme,
  onOpenShortcuts
}: HubViewProps) {
  const shortcuts = useShortcuts();
  const runtime = useMemo(() => getClientRuntime(), []);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void ecosystemServices.db
      .getPref<Record<string, boolean>>("hub-sections-collapsed")
      .then((saved) => {
        if (saved && typeof saved === "object") {
          setCollapsed(saved);
        }
      });
  }, []);

  const toggleSection = (key: "apps" | "tools") => {
    setCollapsed((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      void ecosystemServices.db.setPref("hub-sections-collapsed", next);
      return next;
    });
  };

  const hubApps = useMemo(
    () => apps.filter((app) => !app.hiddenFromHub && !isAppDisabledOnRuntime(app, runtime)),
    [apps, runtime]
  );
  const pageHubs = useMemo(() => hubApps.filter((app) => app.kind !== "tool"), [hubApps]);
  const toolHubs = useMemo(() => hubApps.filter((app) => app.kind === "tool"), [hubApps]);

  const appsOpen = !collapsed.apps;
  const toolsOpen = !collapsed.tools;

  return (
    <div className="hub-shell">
      {/* Single Unified Command Topbar (Account + Version left, Ctrl+K center, Circular Actions right) */}
      <header className="hub-topbar" aria-label="Ekosistem üst çubuğu">
        <div className="hub-topbar-left">
          <HubTopStatus apps={apps} runtime={runtime} />
        </div>

        {runtime.kind !== "mobile" && (
          <button
            type="button"
            className="hub-cmd-trigger"
            onClick={openCommandPalette}
            aria-label="Komut paletini aç"
          >
            <Search size={14} strokeWidth={1.75} aria-hidden="true" />
            <span className="hub-cmd-placeholder">Uygulama, sayfa veya komut ara...</span>
            <kbd className="ui-tooltip-kbd">{formatShortcutLabel(shortcuts.commandPalette)}</kbd>
          </button>
        )}

        <div className="hub-topbar-right">
          <Tooltip content="Klavye Kısayolları" shortcut={shortcuts.openShortcuts} placement="bottom">
            <button
              type="button"
              className="icon-btn hub-top-circle-btn hub-shortcuts-btn"
              onClick={onOpenShortcuts}
              aria-label="Klavye Kısayolları"
            >
              <Keyboard size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </Tooltip>

          <Tooltip
            content={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
            shortcut={shortcuts.toggleTheme}
            placement="bottom"
          >
            <button
              type="button"
              className="icon-btn hub-top-circle-btn theme-toggle-btn"
              onClick={onToggleTheme}
              aria-label={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
            >
              {theme === "light" ? (
                <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        </div>
      </header>

      {/* Full-Width 3D Hub Launcher Grid (Page Hubs + Code/Tool Hubs) */}
      <main className="hub-canvas" aria-label="Ekosistem çalışma alanı">
        {pageHubs.length > 0 && (
          <section className="hub-section-block" aria-label="Sayfa Tabanlı Hub'lar">
            <button
              type="button"
              className={`hub-section-head${appsOpen ? " is-open" : ""}`}
              aria-expanded={appsOpen}
              onClick={() => toggleSection("apps")}
            >
              <span className="hub-section-label">UYGULAMALAR</span>
              <span className="hub-section-count">{pageHubs.length}</span>
              <span className="hub-section-rule" aria-hidden="true" />
              <ChevronDown
                size={14}
                strokeWidth={1.85}
                className={`hub-section-chevron${appsOpen ? " is-open" : ""}`}
                aria-hidden="true"
              />
            </button>
            <div className={`hub-section-collapse${appsOpen ? " is-open" : ""}`}>
              <div className="hub-section-collapse-inner">
                <div className={`hub-apps-grid${pageHubs.length === 2 ? " is-two-col" : ""}`}>
                  {pageHubs.map((app, idx) => (
                    <HubAppCard
                      key={app.id}
                      app={app}
                      shortcutLabel={runtime.kind !== "mobile" && idx < 9 ? `Alt+${idx + 1}` : undefined}
                      disabled={isAppDisabledOnRuntime(app, runtime)}
                      onSelectApp={onSelectApp}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {toolHubs.length > 0 && (
          <section className="hub-section-block" aria-label="Kod ve Araç Hub'ları">
            <button
              type="button"
              className={`hub-section-head${toolsOpen ? " is-open" : ""}`}
              aria-expanded={toolsOpen}
              onClick={() => toggleSection("tools")}
            >
              <span className="hub-section-label">ARAÇLAR &amp; KOD</span>
              <span className="hub-section-count">{toolHubs.length}</span>
              <span className="hub-section-rule" aria-hidden="true" />
              <ChevronDown
                size={14}
                strokeWidth={1.85}
                className={`hub-section-chevron${toolsOpen ? " is-open" : ""}`}
                aria-hidden="true"
              />
            </button>
            <div className={`hub-section-collapse${toolsOpen ? " is-open" : ""}`}>
              <div className="hub-section-collapse-inner">
                <div
                  className={`hub-apps-grid${toolHubs.length === 2 || toolHubs.length === 4 ? " is-two-col" : ""}`}
                >
                  {toolHubs.map((app) => (
                    <HubAppCard
                      key={app.id}
                      app={app}
                      shortcutLabel={runtime.kind === "desktop" ? app.globalShortcut : undefined}
                      disabled={isAppDisabledOnRuntime(app, runtime)}
                      onSelectApp={onSelectApp}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
