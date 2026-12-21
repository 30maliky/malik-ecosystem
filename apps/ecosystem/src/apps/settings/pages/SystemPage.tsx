import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { formatDisplayVersion, type EngineHealth } from "@malik/shared";
import { Badge, Button, useConfirm, useToast } from "@malik/ui";
import { cloudSync, useCloudSyncState } from "../../../core/cloudSync";
import { getAllApps } from "../../../core/registry";
import type { AppRuntimeContext } from "../../../core/types";
import { APP_VERSION, checkForAppUpdate } from "../../../lib/updater";
import { getActiveAppVersion } from "../../../lib/mobileOta";
import {
  fetchReleaseRegistry,
  type ReleaseRegistryHistoryItem
} from "../../../lib/releaseRegistry";
import "../settings.css";

interface SystemPageProps {
  ctx: AppRuntimeContext;
}

export function SystemPage({ ctx }: SystemPageProps) {
  const { toast } = useToast();
  const confirm = useConfirm();
  const cloud = useCloudSyncState();
  const isDesktop = ctx.runtime.kind === "desktop";
  const [signingOut, setSigningOut] = useState(false);
  const [version, setVersion] = useState(() => formatDisplayVersion(APP_VERSION));
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<EngineHealth | null>(null);
  const [pinging, setPinging] = useState(false);
  const [history, setHistory] = useState<ReleaseRegistryHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const apps = getAllApps();

  useEffect(() => {
    if (ctx.runtime.kind !== "mobile" && ctx.runtime.kind !== "desktop") return;
    void getActiveAppVersion().then((v) => setVersion(formatDisplayVersion(v)));
  }, [ctx.runtime.kind]);

  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    void fetchReleaseRegistry()
      .then((reg) => {
        if (cancelled) return;
        setHistory(reg?.history ?? []);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSignOut() {
    const ok = await confirm({
      title: "Oturum kapatılsın mı?",
      description: "Google hesabından çıkış yapılacak. Tekrar giriş yaptığında bulut verilerin otomatik yüklenir.",
      confirmLabel: "Çıkış Yap",
      cancelLabel: "Vazgeç"
    });
    if (!ok) return;
    setSigningOut(true);
    try {
      await cloudSync.signOut();
    } finally {
      setSigningOut(false);
    }
  }

  async function handleCheckUpdate() {
    setChecking(true);
    const res = await checkForAppUpdate(ctx.runtime);
    setChecking(false);
    if (res.status === "up-to-date") {
      toast({
        title: "Uygulama güncel",
        description: `Sürüm ${formatDisplayVersion(res.currentVersion)}`,
        variant: "success"
      });
    } else if (res.status === "update-available") {
      toast({
        title: "Yeni sürüm bulundu",
        description: formatDisplayVersion(res.version),
        variant: "info"
      });
    } else if (res.status === "desktop-checking") {
      toast({ title: "Güncellemeler kontrol ediliyor", description: "Yeni sürüm varsa arka planda indirilecek.", variant: "info" });
    } else if (res.status === "error") {
      toast({ title: "Güncelleme kontrolü başarısız", description: res.error, variant: "warning" });
    } else {
      toast({ title: "Güncelleme sunucusuna ulaşılamadı", description: "İnternet bağlantını kontrol et.", variant: "warning" });
    }
  }

  useEffect(() => {
    if (!isDesktop) return;
    void ctx.services.engine.health().then(setHealth);
  }, [ctx.services.engine, isDesktop]);

  async function handlePingPython() {
    setPinging(true);
    const res = await ctx.services.engine.call<{ python?: string }>({
      engine: "system",
      action: "ping",
      payload: { source: "settings" }
    });
    setPinging(false);

    if (res.ok) {
      toast({
        title: "Python motoru aktif",
        description: `Python ${res.data?.python ?? ""} · ${res.durationMs ?? 0}ms`,
        variant: "success"
      });
    } else {
      toast({
        title: "Python motoru yanıt vermedi",
        description: res.error ?? "Bilinmeyen hata",
        variant: "warning"
      });
    }
  }

  return (
    <div className="stg-page">
      <header className="stg-head">
        <div className="stg-head-copy">
          <span className="stg-kicker">AYARLAR · SİSTEM</span>
          <h1 className="stg-title">{isDesktop ? "Sistem & Motorlar" : "Sistem Bilgileri"}</h1>
          <p className="stg-lead">
            {isDesktop
              ? "Aktif istemci, arka plan Python motoru bağlantısı ve kayıtlı ekosistem uygulamaları."
              : "Aktif istemci, sürüm bilgisi ve kayıtlı ekosistem uygulamaları."}
          </p>
        </div>
      </header>

      {/* Runtime Summary */}
      <section className="stg-section" aria-label="İstemci bilgileri">
        <div className="stg-kv-grid">
          <div className="stg-kv-cell">
            <span className="stg-kv-label">Ekosistem Sürümü</span>
            <span className="stg-kv-val">{formatDisplayVersion(version)}</span>
          </div>
          <div className="stg-kv-cell">
            <span className="stg-kv-label">Aktif İstemci</span>
            <span className="stg-kv-val">{ctx.runtime.label}</span>
          </div>
          <div className="stg-kv-cell">
            <span className="stg-kv-label">Kayıtlı Uygulama</span>
            <span className="stg-kv-val">{apps.length} modül</span>
          </div>
        </div>
      </section>

      <section className="stg-section" aria-label="Hesap ve Oturum">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Hesap &amp; Oturum</h2>
            <p className="stg-section-desc">
              {cloud.userEmail
                ? `Bağlı hesap: ${cloud.userEmail}`
                : "Aktif Google oturumu bulunmuyor."}
            </p>
          </div>
          {cloud.userUid && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<LogOut size={14} />}
              loading={signingOut}
              onClick={() => void handleSignOut()}
            >
              Çıkış Yap
            </Button>
          )}
        </div>
      </section>

      <section className="stg-section" aria-label="Güncelleme">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Güncellemeler</h2>
            <p className="stg-section-desc">
              {isDesktop
                ? "Yeni sürüm varsa arka planda indirilir ve yeniden başlatma teklif edilir."
                : "Uygulama her açılışta otomatik güncellenir; istersen elle de kontrol edebilirsin."}
            </p>
          </div>
          <Button variant="secondary" size="sm" loading={checking} onClick={() => void handleCheckUpdate()}>
            Güncellemeleri Kontrol Et
          </Button>
        </div>
      </section>

      {/* Live Release History from ReleaseRegistry */}
      <section className="stg-section" aria-label="Sürüm geçmişi">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Sürüm Geçmişi</h2>
            <p className="stg-section-desc">
              Yayınlanan ekosistem ve OTA güncellemelerinin kronolojik kaydı.
            </p>
          </div>
        </div>

        {historyLoading ? (
          <div className="stg-history-empty">Sürüm geçmişi yükleniyor...</div>
        ) : history.length === 0 ? (
          <div className="stg-history-empty">Sürüm geçmişi şu an alınamadı.</div>
        ) : (
          <ul className="stg-history-list">
            {history.map((item, idx) => (
              <li key={`${item.version}-${item.date}-${idx}`} className="stg-history-row">
                <div className="stg-history-meta">
                  <Badge variant={item.kind === "release" ? "accent" : "neutral"}>
                    {formatDisplayVersion(item.version)}
                  </Badge>
                  {item.date && <span className="stg-history-date">{item.date}</span>}
                </div>
                {item.notes && <p className="stg-history-notes">{item.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Python Engine (Desktop only) */}
      {isDesktop && (
        <section className="stg-section" aria-label="Python arka plan motoru">
          <div className="stg-section-head">
            <div>
              <h2 className="stg-section-title">Arka Plan Motoru (Python / Polyglot)</h2>
              <p className="stg-section-desc">
                PDF araçları ve bilimsel hesaplamalar için sessizce çalışan yerel köprü.
              </p>
            </div>
            <Badge variant={health?.pythonAvailable ? "success" : "warning"} dot>
              {health ? (health.pythonAvailable ? "Hazır" : "Bulunamadı") : "Kontrol ediliyor"}
            </Badge>
          </div>

          <div className="stg-body">
            <div className="stg-path-box">
              {health
                ? health.pythonAvailable
                  ? `Komut: ${health.pythonCommand}${health.uvAvailable ? " · uv otomatik ortam etkin" : ""}`
                  : "Python / uv bulunamadı (Masaüstü istemcisinde algılanır)."
                : "Motor durumu sorgulanıyor..."}
            </div>

            <div className="stg-actions">
              <Button
                variant="secondary"
                size="sm"
                loading={pinging}
                disabled={!health?.pythonAvailable}
                onClick={() => void handlePingPython()}
              >
                Bağlantıyı Test Et (Ping)
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
