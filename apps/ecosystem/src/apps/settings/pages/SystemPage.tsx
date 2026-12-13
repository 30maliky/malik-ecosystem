import { useEffect, useState } from "react";
import type { EngineHealth } from "@malik/shared";
import { Badge, Button, useToast } from "@malik/ui";
import { getAllApps } from "../../../core/registry";
import type { AppRuntimeContext } from "../../../core/types";
import { APP_VERSION } from "../../../lib/updater";
import "../settings.css";

interface SystemPageProps {
  ctx: AppRuntimeContext;
}

export function SystemPage({ ctx }: SystemPageProps) {
  const { toast } = useToast();
  const isDesktop = ctx.runtime.kind === "desktop";
  const [health, setHealth] = useState<EngineHealth | null>(null);
  const [pinging, setPinging] = useState(false);
  const apps = getAllApps();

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
            <span className="stg-kv-val">v{APP_VERSION}</span>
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
