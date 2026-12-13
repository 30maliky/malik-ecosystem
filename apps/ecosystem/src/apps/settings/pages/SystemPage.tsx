import { useEffect, useState } from "react";
import type { EngineHealth } from "@malik/shared";
import { Badge, Button, useToast } from "@malik/ui";
import { getAllApps } from "../../../core/registry";
import type { AppRuntimeContext } from "../../../core/types";
import { APP_VERSION, checkForAppUpdate } from "../../../lib/updater";
import { getActiveAppVersion } from "../../../lib/mobileOta";
import "../settings.css";

interface SystemPageProps {
  ctx: AppRuntimeContext;
}

export function SystemPage({ ctx }: SystemPageProps) {
  const { toast } = useToast();
  const isDesktop = ctx.runtime.kind === "desktop";
  const [version, setVersion] = useState(APP_VERSION);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<EngineHealth | null>(null);
  const [pinging, setPinging] = useState(false);
  const apps = getAllApps();

  useEffect(() => {
    if (ctx.runtime.kind !== "mobile") return;
    void getActiveAppVersion().then(setVersion);
  }, [ctx.runtime.kind]);

  async function handleCheckUpdate() {
    setChecking(true);
    const res = await checkForAppUpdate(ctx.runtime);
    setChecking(false);
    if (res.status === "up-to-date") {
      toast({ title: "Uygulama güncel", description: `Sürüm ${res.currentVersion}`, variant: "success" });
    } else if (res.status === "update-available") {
      toast({ title: "Yeni sürüm bulundu", description: res.version, variant: "info" });
    } else if (res.status === "desktop-checking") {
      toast({ title: "Güncellemeler kontrol ediliyor", description: "Yeni sürüm varsa arka planda indirilecek.", variant: "info" });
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
            <span className="stg-kv-val">{version.startsWith("0.1.0-") ? version : `v${version}`}</span>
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

      {/* Registered Apps */}
      <section className="stg-section" aria-label="Kayıtlı uygulamalar">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Kayıtlı Uygulamalar</h2>
            <p className="stg-section-desc">
              <code>apps/*/manifest.tsx</code> üzerinden otomatik keşfedilen tüm modüller.
            </p>
          </div>
        </div>

        <div className="stg-app-list">
          {apps.map((app) => (
            <div key={app.id} className="stg-app-row">
              <div className="stg-app-left">
                <span className="stg-app-icon" aria-hidden="true">
                  {app.icon}
                </span>
                <div className="stg-app-copy">
                  <span className="stg-app-name">{app.name}</span>
                  <span className="stg-app-desc">{app.description}</span>
                </div>
              </div>
              <Badge variant="neutral">/{app.id}</Badge>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
