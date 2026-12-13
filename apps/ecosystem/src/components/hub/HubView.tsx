import { useEffect, useMemo, useState, type MouseEvent } from "react";
import {
  ArrowRight,
  Calendar,
  Cloud,
  CloudOff,
  Database,
  Keyboard,
  LayoutGrid,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Terminal
} from "lucide-react";
import type { DatabaseInfo, EngineHealth, ThemeMode } from "@malik/shared";
import { Badge, Tooltip } from "@malik/ui";
import { cloudSync, useCloudSyncState } from "../../core/cloudSync";
import { isAppDisabledOnRuntime } from "../../core/registry";
import { ecosystemServices } from "../../core/services";
import { formatShortcutLabel, useShortcuts } from "../../core/shortcuts";
import type { EcosystemAppDefinition } from "../../core/types";
import { getClientRuntime } from "../../lib/runtime";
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
  disabled,
  onSelectApp
}: {
  app: EcosystemAppDefinition;
  shortcutIdx: number;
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
                  <Badge variant="success" dot>
                    {toolStatus.label}
                  </Badge>
                )}
                {shortcutIdx < 9 && <kbd className="ui-tooltip-kbd">Alt+{shortcutIdx + 1}</kbd>}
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
  onOpenSettings,
  onOpenShortcuts
}: HubViewProps) {
  const shortcuts = useShortcuts();
  const runtime = useMemo(() => getClientRuntime(), []);
  const cloud = useCloudSyncState();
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
          <Search size={14} strokeWidth={1.75} aria-hidden="true" />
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
              <LayoutGrid size={17} strokeWidth={1.7} aria-hidden="true" />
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
              <Keyboard size={17} strokeWidth={1.7} aria-hidden="true" />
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
                <Sun size={18} strokeWidth={1.7} aria-hidden="true" />
              ) : (
                <Moon size={18} strokeWidth={1.7} aria-hidden="true" />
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
                  disabled={isAppDisabledOnRuntime(app, runtime)}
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
                  disabled={isAppDisabledOnRuntime(app, runtime)}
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
            onClick={() => {
              if (cloud.status === "synced" || cloud.status === "error") {
                void cloudSync.syncNow();
              } else {
                onSelectApp("settings", "database");
              }
            }}
          >
            <span
              className={`hub-status-dot ${
                cloud.status === "synced"
                  ? "is-ok"
                  : cloud.status === "syncing" || cloud.status === "connecting"
                    ? "is-warn"
                    : cloud.status === "error"
                      ? "is-err"
                      : ""
              }`}
              aria-hidden="true"
            />
            {cloud.status === "syncing" || cloud.status === "connecting" ? (
              <RefreshCw size={13} strokeWidth={1.75} aria-hidden="true" />
            ) : cloud.status === "synced" ? (
              <Cloud size={13} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <CloudOff size={13} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="hub-status-key">Firebase</span>
            <span className="hub-status-val">
              {cloud.status === "synced"
                ? "Senkron"
                : cloud.status === "syncing" || cloud.status === "connecting"
                  ? "Eşitleniyor..."
                  : cloud.status === "error"
                    ? "Hata · Yenile"
                    : "Giriş Yap"}
            </span>
          </button>

          {dbInfo && (
            <button
              type="button"
              className="hub-status-seg"
              onClick={() => onSelectApp("settings", "database")}
            >
              <Database size={13} strokeWidth={1.75} aria-hidden="true" />
              <span className="hub-status-key">Önbellek</span>
              <span className="hub-status-val">{formatBytes(dbInfo.sizeBytes)}</span>
            </button>
          )}

          {dbInfo && dbInfo.backupDir && (
            <button
              type="button"
              className="hub-status-seg"
              onClick={() => onSelectApp("settings", "database")}
            >
              <Cloud size={13} strokeWidth={1.75} aria-hidden="true" />
              <span className="hub-status-key">{isDriveBackup ? "Google Drive" : "Yedek"}</span>
              <span className="hub-status-val">{backupTime ?? "Bağlı"}</span>
            </button>
          )}

          {runtime.kind === "desktop" && engineHealth && (
            <button
              type="button"
              className="hub-status-seg"
              onClick={() => onSelectApp("settings", "system")}
            >
              <Terminal size={13} strokeWidth={1.75} aria-hidden="true" />
              <span className="hub-status-key">Python</span>
              <span className={`hub-status-val ${engineHealth.pythonAvailable ? "is-accent" : ""}`}>
                {engineHealth.pythonAvailable ? "Hazır" : "Pasif"}
              </span>
            </button>
          )}
        </div>

        <div className="hub-status-group is-right">
          <span className="hub-status-meta">
            <Calendar size={12} strokeWidth={1.75} aria-hidden="true" />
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
