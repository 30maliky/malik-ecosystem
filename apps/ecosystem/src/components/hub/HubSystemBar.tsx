import { useEffect, useState } from "react";
import { AlertTriangle, Cpu, RefreshCw, WifiOff } from "lucide-react";
import { formatDisplayVersion, type EngineHealth } from "@malik/shared";
import { Badge, Tooltip } from "@malik/ui";
import { useCloudSyncState } from "../../core/cloudSync";
import { ecosystemServices } from "../../core/services";
import type { EcosystemAppDefinition } from "../../core/types";
import { getActiveAppVersion } from "../../lib/mobileOta";
import type { ClientRuntime } from "../../lib/runtime";
import { APP_VERSION } from "../../lib/updater";
import { HubSystemModals, type HubSystemModalKind } from "./HubSystemModals";

interface HubTopStatusProps {
  apps: EcosystemAppDefinition[];
  runtime: ClientRuntime;
}

function getFirstName(name: string | null, email: string | null): string {
  if (name && name.trim()) return name.trim().split(/\s+/)[0]!;
  if (email && email.includes("@")) return email.split("@")[0]!;
  return "Hesap";
}

function getInitial(name: string | null, email: string | null): string {
  return (getFirstName(name, email)[0] || "M").toUpperCase();
}

/**
 * Top-left Ecosystem Status Cluster (replaces the old bottom bar):
 * - Account pill: [Google PP] Malik [Senkron] -> Account & Cloud modal
 * - System pill:  [Cpu] v1.0.x [Dev]          -> System & Updates modal
 * - Transient warning pill only when offline or Python engine is missing
 */
export function HubTopStatus({ apps, runtime }: HubTopStatusProps) {
  const cloud = useCloudSyncState();
  const [activeModal, setActiveModal] = useState<HubSystemModalKind>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [engineHealth, setEngineHealth] = useState<EngineHealth | null>(null);
  const [activeVersion, setActiveVersion] = useState<string>(() => formatDisplayVersion(APP_VERSION));
  const [isDesktopDev, setIsDesktopDev] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );

  useEffect(() => {
    setAvatarFailed(false);
  }, [cloud.userPhotoUrl]);

  useEffect(() => {
    if (runtime.kind === "desktop") {
      void ecosystemServices.engine.health().then(setEngineHealth).catch(() => null);
      if (window.malikDesktop?.updater?.getOtaState) {
        void window.malikDesktop.updater
          .getOtaState()
          .then((s) => setIsDesktopDev(!s.packaged))
          .catch(() => undefined);
      }
    }
    if (runtime.kind === "desktop" || runtime.kind === "mobile") {
      void getActiveAppVersion().then((v) => setActiveVersion(formatDisplayVersion(v)));
    }
  }, [runtime.kind]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const syncBadgeVariant =
    cloud.status === "synced"
      ? "success"
      : cloud.status === "syncing" || cloud.status === "connecting"
        ? "accent"
        : cloud.status === "error"
          ? "danger"
          : "neutral";

  const syncShortLabel =
    cloud.status === "synced"
      ? "Senkron"
      : cloud.status === "syncing" || cloud.status === "connecting"
        ? "Eşitleniyor"
        : cloud.status === "error"
          ? "Hata"
          : "Kapalı";

  const pythonMissing =
    runtime.kind === "desktop" && engineHealth !== null && !engineHealth.pythonAvailable;

  return (
    <>
      <div className="hub-top-status-cluster" aria-label="Hesap ve sistem durumu">
        <Tooltip content="Google hesabı ve bulut eşitleme" placement="bottom">
          <button
            type="button"
            className="hub-top-pill hub-top-pill-account"
            onClick={() => setActiveModal("account")}
          >
            <span className="hub-status-avatar" aria-hidden="true">
              {cloud.userPhotoUrl && !avatarFailed ? (
                <img
                  src={cloud.userPhotoUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <span>{getInitial(cloud.userName, cloud.userEmail)}</span>
              )}
            </span>
            <span className="hub-status-key">{getFirstName(cloud.userName, cloud.userEmail)}</span>
            {cloud.status === "syncing" || cloud.status === "connecting" ? (
              <RefreshCw size={12} strokeWidth={1.8} className="hub-spin" aria-hidden="true" />
            ) : null}
            <Badge variant={syncBadgeVariant} dot>
              {syncShortLabel}
            </Badge>
          </button>
        </Tooltip>

        <Tooltip content="Sistem, motorlar, güncellemeler ve sürüm geçmişi" placement="bottom">
          <button
            type="button"
            className="hub-top-pill hub-top-pill-system"
            onClick={() => setActiveModal("system")}
          >
            <Cpu size={14} strokeWidth={1.75} className="hub-dock-icon" aria-hidden="true" />
            <span className="hub-status-ver-text">{formatDisplayVersion(activeVersion)}</span>
            {isDesktopDev && <Badge variant="accent">Dev</Badge>}
            {pythonMissing && (
              <AlertTriangle size={13} strokeWidth={1.9} className="hub-top-warn-ico" aria-hidden="true" />
            )}
          </button>
        </Tooltip>

        {!isOnline && (
          <Badge variant="warning" dot>
            <WifiOff size={11} strokeWidth={1.8} aria-hidden="true" />
            Çevrimdışı
          </Badge>
        )}
      </div>

      <HubSystemModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        runtime={runtime}
        activeVersion={activeVersion}
        isDesktopDev={isDesktopDev}
        appCount={apps.filter((app) => !app.hiddenFromHub).length}
        engineHealth={engineHealth}
        onEngineHealthUpdate={setEngineHealth}
      />
    </>
  );
}
