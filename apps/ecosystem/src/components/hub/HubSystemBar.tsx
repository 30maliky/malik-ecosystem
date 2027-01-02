import { useEffect, useState } from "react";
import { AlertTriangle, Cpu, WifiOff } from "lucide-react";
import type { EngineHealth } from "@malik/shared";
import { Badge, Tooltip } from "@malik/ui";
import { useCloudSyncState } from "../../core/cloudSync";
import { ecosystemServices } from "../../core/services";
import type { EcosystemAppDefinition } from "../../core/types";
import { useMobileOtaState } from "../../lib/mobileOta";
import type { ClientRuntime } from "../../lib/runtime";
import { HubAccountPopover } from "./HubAccountPopover";
import { HubSystemModals, type HubSystemModalKind } from "./HubSystemModals";

interface HubTopStatusProps {
  apps: EcosystemAppDefinition[];
  runtime: ClientRuntime;
}

function getFirstName(name: string | null, email: string | null): string {
  if (name?.trim()) return name.trim().split(/\s+/)[0]!;
  if (email?.includes("@")) return email.split("@")[0]!;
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
  const [accountOpen, setAccountOpen] = useState(false);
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

  const syncDotClass =
    cloud.status === "synced"
      ? "is-success"
      : cloud.status === "syncing" || cloud.status === "connecting"
        ? "is-accent is-pulse"
        : cloud.status === "error"
          ? "is-danger"
          : "is-neutral";

  const syncTooltip =
    cloud.status === "synced"
      ? "Bulut senkron · Google hesabı"
      : cloud.status === "syncing" || cloud.status === "connecting"
        ? "Bulut eşitleniyor..."
        : cloud.status === "error"
          ? "Bulut eşitleme hatası"
          : "Bulut eşitleme kapalı";

  const hasUpdate = ota.phase === "available";
  const updateChecking = ota.phase === "checking" || ota.phase === "downloading" || ota.phase === "applying";

  const systemDotClass = isDesktopDev
    ? "is-accent"
    : hasUpdate
      ? "is-accent is-pulse"
      : updateChecking
        ? "is-neutral is-pulse"
        : "is-success";

  const systemTooltip = isDesktopDev
    ? "Geliştirici modu · Sistem ve motorlar"
    : hasUpdate
      ? "Yeni güncelleme hazır · Tıkla ve güncelle"
      : updateChecking
        ? "Güncelleme kontrol ediliyor..."
        : "Sistem güncel · Motorlar ve güncellemeler";

  const pythonMissing =
    runtime.kind === "desktop" && engineHealth !== null && !engineHealth.pythonAvailable;

  return (
    <>
      <div className="hub-top-status-cluster" aria-label="Hesap ve sistem durumu">
        <Tooltip content={syncTooltip} placement="bottom">
          <button
            type="button"
            className={`hub-top-pill hub-top-pill-account${accountOpen ? " is-active" : ""}`}
            aria-label={syncTooltip}
            aria-expanded={accountOpen}
            onClick={() => {
              setActiveModal(null);
              setAccountOpen((prev) => !prev);
            }}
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
            <span className={`hub-status-dot ${syncDotClass}`} aria-hidden="true" />
          </button>
        </Tooltip>

        <Tooltip content={systemTooltip} placement="bottom">
          <button
            type="button"
            className="hub-top-pill hub-top-pill-system"
            aria-label={systemTooltip}
            onClick={() => {
              setAccountOpen(false);
              setActiveModal("system");
            }}
          >
            <span className="hub-status-sys-ico" aria-hidden="true">
              <Cpu size={13} strokeWidth={1.85} />
            </span>
            <span className="hub-status-key">Sistem</span>
            <span className={`hub-status-dot ${systemDotClass}`} aria-hidden="true" />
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

      <HubAccountPopover
        open={accountOpen}
        runtime={runtime}
        onClose={() => setAccountOpen(false)}
      />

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
