import { useEffect, useState } from "react";
import { AlertTriangle, Cpu, RefreshCw, WifiOff } from "lucide-react";
import type { EngineHealth } from "@malik/shared";
import { Badge, Tooltip } from "@malik/ui";
import { useCloudSyncState } from "../../core/cloudSync";
import { ecosystemServices } from "../../core/services";
import type { EcosystemAppDefinition } from "../../core/types";
import { useMobileOtaState } from "../../lib/mobileOta";
import type { ClientRuntime } from "../../lib/runtime";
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
 * Top-left Ecosystem Status Cluster:
 * - Account pill: [Google PP] Malik [Senkron]  -> Account & Cloud modal
 * - System pill:  [Cpu] Sistem [Güncel / Güncelleme] -> System & Updates modal
 * - Transient warning pill only when offline or Python engine is missing
 */
export function HubTopStatus({ apps, runtime }: HubTopStatusProps) {
  const cloud = useCloudSyncState();
  const ota = useMobileOtaState();
  const [activeModal, setActiveModal] = useState<HubSystemModalKind>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [engineHealth, setEngineHealth] = useState<EngineHealth | null>(null);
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

  const hasUpdate = ota.phase === "available";
  const updateChecking = ota.phase === "checking" || ota.phase === "downloading" || ota.phase === "applying";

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

        <Tooltip content="Sistem, motorlar ve güncelleme durumu" placement="bottom">
          <button
            type="button"
            className="hub-top-pill hub-top-pill-system"
            onClick={() => setActiveModal("system")}
          >
            <span className="hub-status-sys-ico" aria-hidden="true">
              <Cpu size={13} strokeWidth={1.85} />
            </span>
            <span className="hub-status-key">Sistem</span>
            {isDesktopDev ? (
              <Badge variant="accent">Dev</Badge>
            ) : hasUpdate ? (
              <Badge variant="accent" dot>
                Güncelleme
              </Badge>
            ) : (
              <Badge variant={updateChecking ? "neutral" : "success"} dot>
                {updateChecking ? "Kontrol" : "Güncel"}
              </Badge>
            )}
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
        hasUpdate={hasUpdate}
        isDesktopDev={isDesktopDev}
        appCount={apps.filter((app) => !app.hiddenFromHub).length}
        engineHealth={engineHealth}
        onEngineHealthUpdate={setEngineHealth}
      />
    </>
  );
}
