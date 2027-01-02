import { useEffect, useState } from "react";
import { Cpu, RefreshCw } from "lucide-react";
import type { EngineHealth } from "@malik/shared";
import { Badge, Button, Modal, SettingsList, SettingsRow, Switch, useToast } from "@malik/ui";
import { ecosystemServices } from "../../core/services";
import { confirmAndDownloadUpdate } from "../../lib/mobileOta";
import type { ClientRuntime } from "../../lib/runtime";
import { checkForAppUpdate } from "../../lib/updater";

export type HubSystemModalKind = "system" | null;

interface HubSystemModalsProps {
  activeModal: HubSystemModalKind;
  onClose: () => void;
  runtime: ClientRuntime;
  hasUpdate: boolean;
  isDesktopDev: boolean;
  appCount: number;
  engineHealth: EngineHealth | null;
  onEngineHealthUpdate: (next: EngineHealth | null) => void;
}

export function HubSystemModals({
  activeModal,
  onClose,
  runtime,
  hasUpdate,
  isDesktopDev,
  appCount,
  engineHealth,
  onEngineHealthUpdate
}: HubSystemModalsProps) {
  const { toast } = useToast();

  const [pinging, setPinging] = useState(false);
  const [pingInfo, setPingInfo] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [autoLaunchSupported, setAutoLaunchSupported] = useState(false);
  const [closeToTray, setCloseToTray] = useState(false);
  const [closeToTraySupported, setCloseToTraySupported] = useState(false);

  useEffect(() => {
    if (activeModal !== "system") return;
    let cancelled = false;
    setPingInfo(null);

    if (runtime.kind === "desktop") {
      void ecosystemServices.engine.health().then(onEngineHealthUpdate).catch(() => null);
      void ecosystemServices.system
        .getAutoLaunch()
        .then((res) => {
          if (!cancelled) {
            setAutoLaunch(res.enabled);
            setAutoLaunchSupported(res.supported);
          }
        })
        .catch(() => {
          if (!cancelled) setAutoLaunchSupported(false);
        });
      void ecosystemServices.system
        .getCloseToTray()
        .then((res) => {
          if (!cancelled) {
            setCloseToTray(res.enabled);
            setCloseToTraySupported(res.supported);
          }
        })
        .catch(() => {
          if (!cancelled) setCloseToTraySupported(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeModal, onEngineHealthUpdate, runtime.kind]);

  async function handlePingPython() {
    setPinging(true);
    const res = await ecosystemServices.engine.call<{ python?: string }>({
      engine: "system",
      action: "ping",
      payload: { source: "hub-system-modal" }
    });
    setPinging(false);
    if (res.ok) {
      const summary = `Python ${res.data?.python ?? ""} · ${res.durationMs ?? 0}ms`;
      setPingInfo(summary);
      toast({ title: "Python motoru aktif", description: summary, variant: "success" });
    } else {
      setPingInfo(null);
      toast({
        title: "Python motoru yanıt vermedi",
        description: res.error ?? "Bilinmeyen hata",
        variant: "warning"
      });
    }
  }

  async function handleAutoLaunchChange(enabled: boolean) {
    setAutoLaunch(enabled);
    const res = await ecosystemServices.system.setAutoLaunch(enabled);
    if (res.ok) {
      toast({
        title: enabled ? "Windows açılışında başlatma açıldı" : "Windows açılışında başlatma kapatıldı",
        variant: "success",
        durationMs: 2000
      });
    } else {
      setAutoLaunch(!enabled);
      toast({
        title: "Ayar güncellenemedi",
        description: res.error ?? "Bilinmeyen hata.",
        variant: "danger"
      });
    }
  }

  async function handleCloseToTrayChange(enabled: boolean) {
    setCloseToTray(enabled);
    const res = await ecosystemServices.system.setCloseToTray(enabled);
    if (res.ok) {
      window.dispatchEvent(new CustomEvent("malik:close-to-tray-changed", { detail: enabled }));
      toast({
        title: enabled ? "Arka planda çalışma açıldı" : "Arka planda çalışma kapatıldı",
        description: enabled
          ? "Pencereyi kapattığında (×) sistem tepsisinde çalışmaya devam eder."
          : "Pencereyi kapattığında uygulama tamamen sonlanır.",
        variant: "success",
        durationMs: 2200
      });
    } else {
      setCloseToTray(!enabled);
    }
  }

  async function handleCheckUpdate() {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    onClose();
    // Play signature full-screen LogoLoader splash (F5 feel) while checking & applying updates
    window.dispatchEvent(new CustomEvent("malik:trigger-update-loader"));

    const res = await checkForAppUpdate(runtime);
    setCheckingUpdate(false);

    if (res.status === "update-available") {
      // Auto-start download & apply directly from the loading screen (zero extra click/toast)
      void confirmAndDownloadUpdate();
      return;
    }

    if (res.status === "up-to-date" || res.status === "desktop-checking") {
      toast({
        title: "Uygulama güncel",
        description: "En son halini kullanıyorsun.",
        variant: "success",
        durationMs: 2000
      });
    } else if (res.status === "dev-mode") {
      toast({
        title: "Geliştirici modu aktif",
        description: "Yerel kaynak kod çalışıyor.",
        variant: "info",
        durationMs: 2000
      });
    } else if (res.status === "error") {
      toast({ title: "Güncelleme kontrolü başarısız", description: res.error, variant: "warning" });
    } else {
      toast({
        title: "Güncelleme sunucusuna ulaşılamadı",
        description: "İnternet bağlantını kontrol et.",
        variant: "warning"
      });
    }
  }

  return (
    <>
      {/* Birleşik Sistem, Motor & Güncellemeler Modalı */}
      <Modal
        open={activeModal === "system"}
        onClose={onClose}
        title="Sistem & Güncellemeler"
        icon={<Cpu size={16} strokeWidth={1.8} />}
        maxWidth={500}
        footer={
          <div className="hub-sys-modal-footer">
            <Button
              variant="primary"
              size="sm"
              loading={checkingUpdate}
              leftIcon={<RefreshCw size={14} strokeWidth={1.8} />}
              onClick={() => void handleCheckUpdate()}
            >
              Güncellemeleri Kontrol Et
            </Button>
          </div>
        }
      >
        <div className="hub-sys-modal-stack">
          <div className="hub-sys-summary-grid">
            <div className="hub-sys-summary-cell">
              <span className="hub-sys-summary-k">Durum</span>
              <span className="hub-sys-summary-v">
                {isDesktopDev ? (
                  <Badge variant="accent">Geliştirici</Badge>
                ) : hasUpdate ? (
                  <Badge variant="accent" dot>Güncelleme Var</Badge>
                ) : (
                  <Badge variant="success" dot>Güncel</Badge>
                )}
              </span>
            </div>
            <div className="hub-sys-summary-cell">
              <span className="hub-sys-summary-k">İstemci</span>
              <span className="hub-sys-summary-v">{runtime.label}</span>
            </div>
            <div className="hub-sys-summary-cell">
              <span className="hub-sys-summary-k">Uygulamalar</span>
              <span className="hub-sys-summary-v">{appCount} uygulama</span>
            </div>
          </div>

          {runtime.kind === "desktop" && (
            <SettingsList>
              <SettingsRow
                label="Python Motoru"
                description="Ses, medya ve yerel arka plan araçları."
                control={
                  <div className="hub-sys-engine-actions">
                    {pingInfo ? (
                      <span className="hub-sys-kv-v is-mono is-ok">{pingInfo}</span>
                    ) : (
                      <Badge variant={engineHealth?.pythonAvailable ? "success" : "warning"} dot>
                        {engineHealth
                          ? engineHealth.pythonAvailable
                            ? "Hazır"
                            : "Bulunamadı"
                          : "Kontrol..."}
                      </Badge>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={pinging}
                      disabled={!engineHealth?.pythonAvailable}
                      onClick={() => void handlePingPython()}
                    >
                      Ping
                    </Button>
                  </div>
                }
              />
              {autoLaunchSupported && (
                <Switch
                  checked={autoLaunch}
                  onChange={(v) => void handleAutoLaunchChange(v)}
                  label="Windows Açılışında Başlat"
                  description="Bilgisayar açıldığında otomatik başlar."
                />
              )}
              {closeToTraySupported && (
                <Switch
                  checked={closeToTray}
                  onChange={(v) => void handleCloseToTrayChange(v)}
                  label="Kapatınca Arka Planda Çalış"
                  description="Pencere kapatıldığında (×) tepside açık kalır."
                />
              )}
            </SettingsList>
          )}
        </div>
      </Modal>
    </>
  );
}
