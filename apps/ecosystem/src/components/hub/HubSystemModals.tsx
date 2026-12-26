import { useEffect, useState } from "react";
import { Cloud, Cpu, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { formatDisplayVersion, type EngineHealth } from "@malik/shared";
import { Badge, Button, Modal, Scroll, SettingsList, SettingsRow, Switch, useConfirm, useToast } from "@malik/ui";
import { cloudSync, useCloudSyncState } from "../../core/cloudSync";
import { ecosystemServices } from "../../core/services";
import type { ClientRuntime } from "../../lib/runtime";
import { checkForAppUpdate } from "../../lib/updater";
import {
  fetchReleaseRegistry,
  type ReleaseRegistryHistoryItem
} from "../../lib/releaseRegistry";

export type HubSystemModalKind = "account" | "system" | null;

interface HubSystemModalsProps {
  activeModal: HubSystemModalKind;
  onClose: () => void;
  runtime: ClientRuntime;
  activeVersion: string;
  isDesktopDev: boolean;
  appCount: number;
  engineHealth: EngineHealth | null;
  onEngineHealthUpdate: (next: EngineHealth | null) => void;
}

function cleanReleaseNote(note: string): string {
  return note
    .replace(/\s*\[(?:skip-ota|skip ci|ci skip)\]\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatReleaseDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)
    ? `${trimmed.replace(/\s+/, "T")}Z`
    : trimmed;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(parsed.getDate())}.${pad(parsed.getMonth() + 1)}.${parsed.getFullYear()} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

function getInitials(name: string | null, email: string | null): string {
  const src = (name || email || "M").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return (src[0] || "M").toUpperCase();
}

export function HubSystemModals({
  activeModal,
  onClose,
  runtime,
  activeVersion,
  isDesktopDev,
  appCount,
  engineHealth,
  onEngineHealthUpdate
}: HubSystemModalsProps) {
  const { toast } = useToast();
  const confirm = useConfirm();
  const cloud = useCloudSyncState();

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [pingInfo, setPingInfo] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [history, setHistory] = useState<ReleaseRegistryHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [autoLaunchSupported, setAutoLaunchSupported] = useState(false);
  const [closeToTray, setCloseToTray] = useState(false);
  const [closeToTraySupported, setCloseToTraySupported] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [cloud.userPhotoUrl]);

  useEffect(() => {
    if (activeModal !== "system") return;
    let cancelled = false;
    setPingInfo(null);
    setHistoryLoading(true);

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

    void fetchReleaseRegistry()
      .then((reg) => {
        if (!cancelled) setHistory(reg?.history ?? []);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeModal, onEngineHealthUpdate, runtime.kind]);

  const cloudVariant =
    cloud.status === "synced"
      ? "success"
      : cloud.status === "syncing" || cloud.status === "connecting"
        ? "accent"
        : cloud.status === "error"
          ? "danger"
          : "neutral";

  const cloudLabel =
    cloud.status === "synced"
      ? "Bağlı & Senkron"
      : cloud.status === "syncing"
        ? "Eşitleniyor..."
        : cloud.status === "connecting"
          ? "Bağlanıyor..."
          : cloud.status === "error"
            ? "Bağlantı Hatası"
            : "Oturum Kapalı";

  async function handleSyncNow() {
    setCloudBusy(true);
    await cloudSync.syncNow();
    setCloudBusy(false);
    const latest = cloudSync.getState();
    if (latest.status === "error") {
      toast({
        title: "Bulut senkronizasyonu başarısız",
        description: latest.error || "İnternet bağlantını kontrol edip tekrar dene.",
        variant: "danger"
      });
    } else {
      toast({ title: "Bulut senkronizasyonu tamamlandı", variant: "success" });
    }
  }

  async function handleSignOut() {
    const ok = await confirm({
      title: "Oturum kapatılsın mı?",
      description:
        "Google hesabından çıkış yapılacak. Tekrar giriş yaptığında bulut verilerin otomatik yüklenir.",
      confirmLabel: "Çıkış Yap",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    setSigningOut(true);
    try {
      await cloudSync.signOut();
      onClose();
      toast({ title: "Oturum kapatıldı", variant: "info" });
    } finally {
      setSigningOut(false);
    }
  }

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
    setCheckingUpdate(true);
    const res = await checkForAppUpdate(runtime);
    setCheckingUpdate(false);
    if (res.status === "up-to-date") {
      toast({
        title: "Uygulama güncel",
        description: `Sürüm ${formatDisplayVersion(res.currentVersion)}`,
        variant: "success"
      });
    } else if (res.status === "dev-mode") {
      toast({
        title: "Geliştirici modu aktif",
        description: res.latestPublished
          ? `Yerel kaynak kod çalışıyor (yayındaki son OTA: ${formatDisplayVersion(res.latestPublished)}).`
          : "Yerel kaynak kod çalışıyor; OTA paketleri yalnızca kurulu (.exe) sürümde uygulanır.",
        variant: "info"
      });
    } else if (res.status === "update-available") {
      onClose();
      toast({
        title: "Yeni sürüm bulundu",
        description: formatDisplayVersion(res.version),
        variant: "info"
      });
    } else if (res.status === "desktop-checking") {
      toast({
        title: "Güncellemeler kontrol ediliyor",
        description: "Yeni sürüm varsa arka planda indirilecek.",
        variant: "info"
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
      {/* 1. Hesap & Bulut Modalı */}
      <Modal
        open={activeModal === "account"}
        onClose={onClose}
        title="Hesap & Bulut"
        icon={<Cloud size={16} strokeWidth={1.8} />}
        maxWidth={440}
        footer={
          cloud.userUid ? (
            <div className="hub-sys-modal-footer">
              <Button
                variant="danger"
                size="sm"
                leftIcon={<LogOut size={14} strokeWidth={1.8} />}
                loading={signingOut}
                onClick={() => void handleSignOut()}
              >
                Çıkış Yap
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<RefreshCw size={14} strokeWidth={1.8} />}
                loading={cloudBusy || cloud.status === "syncing"}
                onClick={() => void handleSyncNow()}
              >
                Şimdi Eşitle
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className="hub-sys-modal-stack">
          <div className="hub-account-card">
            <div className="hub-account-avatar-lg" aria-hidden="true">
              {cloud.userPhotoUrl && !avatarFailed ? (
                <img
                  src={cloud.userPhotoUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <span>{getInitials(cloud.userName, cloud.userEmail)}</span>
              )}
            </div>
            <div className="hub-account-copy">
              <div className="hub-account-name">{cloud.userName || "Malik Ecosystem"}</div>
              <div className="hub-account-email">{cloud.userEmail || "Oturum bağlı değil"}</div>
            </div>
            <Badge variant={cloudVariant} dot>
              {cloudLabel}
            </Badge>
          </div>

          {cloud.error && <div className="hub-sys-error">{cloud.error}</div>}

          <div className="hub-sys-kv-list">
            <div className="hub-sys-kv-row">
              <span className="hub-sys-kv-k">
                <Cloud size={13} strokeWidth={1.75} aria-hidden="true" />
                Veritabanı
              </span>
              <span className="hub-sys-kv-v">Firebase Firestore</span>
            </div>
            <div className="hub-sys-kv-row">
              <span className="hub-sys-kv-k">
                <ShieldCheck size={13} strokeWidth={1.75} aria-hidden="true" />
                Erişim Politikası
              </span>
              <span className="hub-sys-kv-v is-accent">Özel Alan · Kilitli</span>
            </div>
            <div className="hub-sys-kv-row">
              <span className="hub-sys-kv-k">Son Eşitleme</span>
              <span className="hub-sys-kv-v is-mono">
                {cloud.lastSyncedAt
                  ? new Date(cloud.lastSyncedAt).toLocaleString("tr-TR")
                  : "Henüz eşitlenmedi"}
              </span>
            </div>
          </div>
        </div>
      </Modal>

      {/* 2. Birleşik Sistem, Motor & Güncellemeler Modalı */}
      <Modal
        open={activeModal === "system"}
        onClose={onClose}
        title="Sistem & Güncellemeler"
        icon={<Cpu size={16} strokeWidth={1.8} />}
        maxWidth={runtime.kind === "desktop" ? 820 : 500}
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
        <div
          className={
            runtime.kind === "desktop" ? "hub-sys-two-col" : "hub-sys-modal-stack"
          }
        >
          <div className="hub-sys-col">
            <div className="hub-sys-summary-grid">
              <div className="hub-sys-summary-cell">
                <span className="hub-sys-summary-k">Sürüm</span>
                <span className="hub-sys-summary-v">{formatDisplayVersion(activeVersion)}</span>
              </div>
              <div className="hub-sys-summary-cell">
                <span className="hub-sys-summary-k">İstemci</span>
                <span className="hub-sys-summary-v">
                  {isDesktopDev ? `${runtime.label} · Dev` : runtime.label}
                </span>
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

          <div className="hub-sys-history-box">
            <div className="hub-sys-history-head">
              <span>Sürüm Geçmişi</span>
              <span className="hub-sys-history-count">
                {historyLoading ? "Yükleniyor..." : `${history.length} kayıt`}
              </span>
            </div>
            {historyLoading ? (
              <div className="hub-sys-history-empty">Sürüm geçmişi yükleniyor...</div>
            ) : history.length === 0 ? (
              <div className="hub-sys-history-empty">Sürüm geçmişi şu an alınamadı.</div>
            ) : (
              <Scroll className="hub-sys-history-list" fadeEdges>
                <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {history.slice(0, 12).map((item, idx) => {
                    const notes = item.notes ? cleanReleaseNote(item.notes) : "";
                    const displayVer = formatDisplayVersion(item.version);
                    const isCurrent = displayVer === formatDisplayVersion(activeVersion);
                    return (
                      <li key={`${item.version}-${item.date}-${idx}`} className="hub-sys-history-row">
                        <div className="hub-sys-history-meta">
                          <Badge variant={isCurrent ? "accent" : "neutral"} dot={isCurrent}>
                            {displayVer}
                          </Badge>
                          {item.date && (
                            <span className="hub-sys-history-date">
                              {formatReleaseDate(item.date)}
                            </span>
                          )}
                        </div>
                        {notes && <p className="hub-sys-history-notes">{notes}</p>}
                      </li>
                    );
                  })}
                </ul>
              </Scroll>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
