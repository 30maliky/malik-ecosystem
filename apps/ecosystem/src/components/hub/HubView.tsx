import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { Settings } from "lucide-react";
import type { DatabaseInfo, EngineHealth, ThemeMode } from "@malik/shared";
import { Badge, Tooltip } from "@malik/ui";
import { ecosystemServices } from "../../core/services";
import { formatShortcutLabel, useShortcuts } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";
import { APP_VERSION } from "../../lib/updater";

interface HubViewProps {
  apps: EcosystemAppDefinition[];
  theme: ThemeMode;
  onSelectApp: (appId: string, routeId?: string) => void;
  onToggleTheme: (event: MouseEvent<HTMLButtonElement>) => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function openCommandPalette() {
  window.dispatchEvent(new CustomEvent("malik:open-command-palette"));
}

function handleCardMouseMove(event: MouseEvent<HTMLElement>) {
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  const px = (event.clientX - rect.left) / rect.width;
  const py = (event.clientY - rect.top) / rect.height;
  const rotateY = (px - 0.5) * 7; // subtle ±3.5deg
  const rotateX = (0.5 - py) * 6; // subtle ±3deg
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
  shortcutIdx,
  onSelectApp
}: {
  app: EcosystemAppDefinition;
  shortcutIdx: number;
  onSelectApp: (appId: string) => void;
}) {
  const toolStatus = app.useToolStatus ? app.useToolStatus() : undefined;

  return (
    <div className="hub-card-perspective">
      <button
        type="button"
        className={`hub-card-3d${toolStatus?.active ? " is-tool-active" : ""}`}
        onClick={() => onSelectApp(app.id)}
        onMouseMove={handleCardMouseMove}
        onMouseLeave={handleCardMouseLeave}
      >
        <span className="hub-card-sheen" aria-hidden="true" />

        <div className="hub-card-top">
          <span className="hub-card-icon" aria-hidden="true">
            {app.icon}
          </span>
          <div className="hub-card-top-right">
            {toolStatus?.active && toolStatus.label && (
              <Badge variant="success" dot>
                {toolStatus.label}
              </Badge>
            )}
            {shortcutIdx < 9 && <kbd className="ui-tooltip-kbd">Alt+{shortcutIdx + 1}</kbd>}
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              width="14"
              height="14"
              className="hub-card-arrow"
              aria-hidden="true"
            >
              <path
                d="M3.5 8h9M9 4.5L12.5 8 9 11.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <div className="hub-card-copy">
          <div className="hub-card-title-row">
            <h2 className="hub-card-title">{app.name}</h2>
            {app.subtitle && <span className="hub-card-sub">{app.subtitle}</span>}
          </div>
          <p className="hub-card-desc">{app.description}</p>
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
  onOpenSettings,
  onOpenShortcuts
}: HubViewProps) {
  const shortcuts = useShortcuts();
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);
  const [engineHealth, setEngineHealth] = useState<EngineHealth | null>(null);
  const [now, setNow] = useState(() => new Date());

  const hubApps = useMemo(() => apps.filter((app) => !app.hiddenFromHub), [apps]);
  const pageHubs = useMemo(() => hubApps.filter((app) => app.kind !== "tool"), [hubApps]);
  const toolHubs = useMemo(() => hubApps.filter((app) => app.kind === "tool"), [hubApps]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void ecosystemServices.db.info().then(setDbInfo).catch(() => null);
    void ecosystemServices.engine.health().then(setEngineHealth).catch(() => null);
  }, []);

  const isDriveBackup = Boolean(
    dbInfo?.backupDir && /drive'ım|my drive|google drive/i.test(dbInfo.backupDir)
  );
  const backupTime = dbInfo?.lastBackupAt
    ? new Date(dbInfo.lastBackupAt).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit"
      })
    : null;
  const fullDateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("tr-TR", {
        day: "numeric",
        month: "long",
        weekday: "long"
      }).format(now),
    [now]
  );
  const timeOnlyLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("tr-TR", {
        hour: "2-digit",
        minute: "2-digit"
      }).format(now),
    [now]
  );

  return (
    <div className="hub-shell">
      {/* Transparent Minimal Topbar with centered Command Search */}
      <header className="hub-topbar" aria-label="Ekosistem üst çubuğu">
        <div className="hub-topbar-left">
          <img
            src="./logo-circle.png"
            alt="Malik Ecosystem Logo"
            className="hub-brand-logo"
            width={30}
            height={30}
          />
          <span className="hub-brand-title">Malik Ecosystem</span>
        </div>

        <button
          type="button"
          className="hub-cmd-trigger"
          onClick={openCommandPalette}
          aria-label="Komut paletini aç"
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            width="14"
            height="14"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.5 13.5L17 17" strokeLinecap="round" />
          </svg>
          <span className="hub-cmd-placeholder">Uygulama, sayfa veya komut ara...</span>
          <kbd className="ui-tooltip-kbd">{formatShortcutLabel(shortcuts.commandPalette)}</kbd>
        </button>

        <div className="hub-topbar-right">
          <Tooltip content="UI Kit (Tasarım Sistemi)" shortcut={shortcuts.openUiKit} placement="bottom">
            <button
              type="button"
              className="icon-btn"
              onClick={() => onSelectApp("ui-kit")}
              aria-label="UI Kit"
            >
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="17" height="17">
                <rect x="3" y="3" width="6" height="6" rx="1.4" />
                <rect x="11" y="3" width="6" height="6" rx="1.4" />
                <rect x="3" y="11" width="6" height="6" rx="1.4" />
                <rect x="11" y="11" width="6" height="6" rx="1.4" />
              </svg>
            </button>
          </Tooltip>

          <Tooltip content="Ayarlar & Veritabanı" shortcut={shortcuts.openSettings} placement="bottom">
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenSettings}
              aria-label="Ayarlar ve Veritabanı"
            >
              <Settings size={17} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </Tooltip>

          <Tooltip content="Klavye Kısayolları" shortcut={shortcuts.openShortcuts} placement="bottom">
            <button
              type="button"
              className="icon-btn hub-shortcuts-btn"
              onClick={onOpenShortcuts}
              aria-label="Klavye Kısayolları"
            >
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="17" height="17">
                <rect x="2.8" y="5" width="14.4" height="10" rx="2" />
                <path d="M5.8 8.5h1.4M9.3 8.5h1.4M12.8 8.5h1.4M6.5 11.8h7" strokeLinecap="round" />
              </svg>
            </button>
          </Tooltip>

          <Tooltip
            content={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
            shortcut={shortcuts.toggleTheme}
            placement="bottom"
          >
            <button
              type="button"
              className="icon-btn theme-toggle-btn"
              onClick={onToggleTheme}
              aria-label={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
            >
              {theme === "light" ? (
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="18" height="18">
                  <circle cx="10" cy="10" r="3.5" />
                  <path
                    d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" width="18" height="18">
                  <path d="M15.8 12.2A6.5 6.5 0 017.8 4.2a6.5 6.5 0 108 8z" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          </Tooltip>
        </div>
      </header>

      {/* Full-Width 3D Hub Launcher Grid (Page Hubs + Code/Tool Hubs) */}
      <main className="hub-canvas" aria-label="Ekosistem çalışma alanı">
        {pageHubs.length > 0 && (
          <section className="hub-section-block" aria-label="Sayfa Tabanlı Hub'lar">
            <div className="hub-section-head">
              <span className="hub-section-label">UYGULAMALAR</span>
              <span className="hub-section-count">{pageHubs.length}</span>
            </div>
            <div className="hub-apps-grid">
              {pageHubs.map((app) => (
                <HubAppCard
                  key={app.id}
                  app={app}
                  shortcutIdx={hubApps.findIndex((h) => h.id === app.id)}
                  onSelectApp={onSelectApp}
                />
              ))}
            </div>
          </section>
        )}

        {toolHubs.length > 0 && (
          <section className="hub-section-block" aria-label="Kod ve Araç Hub'ları">
            <div className="hub-section-head">
              <span className="hub-section-label">ARAÇLAR &amp; KOD</span>
              <span className="hub-section-count">{toolHubs.length}</span>
            </div>
            <div className="hub-apps-grid">
              {toolHubs.map((app) => (
                <HubAppCard
                  key={app.id}
                  app={app}
                  shortcutIdx={hubApps.findIndex((h) => h.id === app.id)}
                  onSelectApp={onSelectApp}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Sleek Panel System Status Bar */}
      <footer className="panel hub-status-bar" aria-label="Sistem durumu">
        <div className="hub-status-group">
          <button
            type="button"
            className="hub-status-seg"
            onClick={() => onSelectApp("settings", "database")}
          >
            <span className={`hub-status-dot ${dbInfo ? "is-ok" : ""}`} aria-hidden="true" />
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" width="13" height="13" aria-hidden="true">
              <ellipse cx="8" cy="4.2" rx="4.8" ry="1.9" />
              <path d="M3.2 4.2v7.6c0 1.05 2.15 1.9 4.8 1.9s4.8-.85 4.8-1.9V4.2" />
              <path d="M3.2 8c0 1.05 2.15 1.9 4.8 1.9s4.8-.85 4.8-1.9" />
            </svg>
            <span className="hub-status-key">malik.db</span>
            <span className="hub-status-val">
              {dbInfo ? formatBytes(dbInfo.sizeBytes) : "Web"}
            </span>
          </button>

          {dbInfo && (
            <button
              type="button"
              className="hub-status-seg"
              onClick={() => onSelectApp("settings", "database")}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" width="13" height="13" aria-hidden="true">
                <path d="M4.5 12.2h7.2a2.6 2.6 0 00.5-5.15A3.8 3.8 0 005 5.6a2.8 2.8 0 00-.5 6.6z" strokeLinejoin="round" />
              </svg>
              <span className="hub-status-key">{isDriveBackup ? "Google Drive" : "Yedek"}</span>
              <span className="hub-status-val">
                {backupTime ?? (dbInfo.backupDir ? "Bağlı" : "Seçilmedi")}
              </span>
            </button>
          )}

          {engineHealth && (
            <button
              type="button"
              className="hub-status-seg"
              onClick={() => onSelectApp("settings", "system")}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" width="13" height="13" aria-hidden="true">
                <rect x="2.5" y="3" width="11" height="10" rx="1.8" />
                <path d="M5.2 6.4L7.2 8l-2 1.6M8.5 9.6h2.3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="hub-status-key">Python</span>
              <span className={`hub-status-val ${engineHealth.pythonAvailable ? "is-accent" : ""}`}>
                {engineHealth.pythonAvailable ? "Hazır" : "Pasif"}
              </span>
            </button>
          )}
        </div>

        <div className="hub-status-group is-right">
          <span className="hub-status-meta">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" width="12" height="12" aria-hidden="true">
              <rect x="2.2" y="3.2" width="11.6" height="10.6" rx="1.8" />
              <path d="M2.2 6.5h11.6M5.4 2v2.2M10.6 2v2.2" strokeLinecap="round" />
            </svg>
            <span>{fullDateLabel}</span>
            <span className="hub-status-sep" aria-hidden="true">·</span>
            <span className="hub-status-num">{timeOnlyLabel}</span>
          </span>
          <span className="hub-status-meta">
            <span className="hub-status-num">{hubApps.length}</span>
            <span>Hub</span>
          </span>
          <span className="hub-status-meta is-ver">v{APP_VERSION}</span>
        </div>
      </footer>
    </div>
  );
}
