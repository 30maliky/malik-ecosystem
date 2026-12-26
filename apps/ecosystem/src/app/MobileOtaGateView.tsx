import { Badge, Button, LogoLoader } from "@malik/ui";
import {
  confirmAndDownloadUpdate,
  dismissAvailableUpdate,
  type MobileOtaState
} from "../lib/mobileOta";

/** Ham sürüm notunu conventional-commit öneklerinden temizleyip okunabilir maddelere ayırır. */
function formatReleaseNotes(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .replace(/\[skip-ota\]/gi, "")
    .split(/\r?\n|•|;/)
    .map((line) =>
      line
        .trim()
        .replace(/^[-*]\s+/, "")
        .replace(/^(feat|fix|chore|refactor|perf|style|docs|security)(\([^)]*\))?:\s*/i, "")
        .trim()
    )
    .filter(Boolean)
    .map((line) => line.charAt(0).toUpperCase() + line.slice(1));
}

/** Mobil OTA ve masaüstü güncelleme indirilirken / onay beklerken gösterilen tam ekran kapı. */
export function MobileOtaGateView({ ota }: { ota: MobileOtaState }) {
  const isAvailable = ota.phase === "available";
  const isDownloading = ota.phase === "downloading";
  const isApplying = ota.phase === "applying";
  const isError = ota.phase === "error";
  const noteItems = formatReleaseNotes(ota.notes);
  const displayVersion = ota.version
    ? ota.version.startsWith("v")
      ? ota.version
      : `v${ota.version}`
    : null;

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-grid-bg" aria-hidden="true" />
      <main className="auth-gate-main">
        <section className="panel auth-gate-card" aria-live="polite">
          {/* ÜST BANT: Animasyonlu logo + marka + sürüm rozeti */}
          <header className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <span className="auth-gate-logo">
                <LogoLoader size={28} inline loop label="Malik Ecosystem" />
              </span>
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Güncelleme Merkezi</span>
              </div>
            </div>
            {displayVersion && (
              <Badge variant={isError ? "danger" : "neutral"}>
                {displayVersion}
              </Badge>
            )}
          </header>

          {/* ORTA BANT: Durum başlığı, yenilikler veya ilerleme çubuğu */}
          <div className="auth-gate-body">
            <div className="auth-gate-heading">
              <span className={`auth-gate-kicker${isError ? " is-error" : ""}`}>
                {isError
                  ? "GÜNCELLEME HATASI"
                  : isAvailable
                    ? "YENİ SÜRÜM HAZIR"
                    : isApplying
                      ? "UYGULANIYOR"
                      : isDownloading
                        ? "İNDİRİLİYOR"
                        : "KONTROL EDİLİYOR"}
              </span>
              <h1 className="auth-gate-title">
                {isError
                  ? "Güncelleme tamamlanamadı"
                  : isAvailable
                    ? "Yeni güncelleme mevcut"
                    : isApplying
                      ? ota.kind === "desktop"
                        ? "Yeniden başlatılıyor..."
                        : "Yeni sürüm başlatılıyor..."
                      : isDownloading
                        ? "Güncelleme indiriliyor"
                        : "Güncellemeler kontrol ediliyor"}
              </h1>
              <p className="auth-gate-desc">
                {isError
                  ? "Paket indirilirken veya doğrulanırken bir sorun oluştu. Tekrar deneyebilir ya da şimdilik geçebilirsin."
                  : isAvailable
                    ? "Onay verdiğinde güncelleme otomatik indirilecek ve uygulama yenilenecek."
                    : isDownloading
                      ? "Paket doğrulanıp tamamlandığında uygulama kendiliğinden açılacak."
                      : isApplying
                        ? "Yeni sürüm devreye alınıyor, lütfen bekle."
                        : "En güncel ekosistem sürümü doğrulanıyor..."}
              </p>

              {isError && ota.error && (
                <div className="ota-error-box" role="alert">
                  <span className="ota-error-label">HATA DETAYI</span>
                  <p className="ota-error-text">{ota.error}</p>
                </div>
              )}

              {noteItems.length > 0 && (isAvailable || isDownloading || isApplying) && (
                <div className="ota-notes">
                  <span className="ota-notes-label">BU SÜRÜMDEKİ YENİLİKLER</span>
                  <ul className="ota-notes-list">
                    {noteItems.map((item, idx) => (
                      <li key={idx} className="ota-notes-item">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {!isError && !isAvailable && (
              <div className="ota-progress-wrap">
                <div className="ota-progress-track">
                  <div
                    className={`ota-progress-fill${!isDownloading && !isApplying ? " is-indeterminate" : ""}`}
                    style={
                      isDownloading || isApplying ? { width: `${ota.percent}%` } : undefined
                    }
                  />
                </div>
                <div className="ota-progress-meta">
                  <span>
                    {isApplying
                      ? "Paket hazırlanıyor..."
                      : isDownloading
                        ? ota.kind === "desktop"
                          ? "Kurulum paketi indiriliyor"
                          : "Güncelleme paketi indiriliyor"
                        : "Sunucu kontrol ediliyor"}
                  </span>
                  {(isDownloading || isApplying) && (
                    <span className="ota-progress-pct">%{ota.percent}</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ALT BANT: Sade aksiyon çubuğu */}
          {(isError || isAvailable) && (
            <footer className="ota-gate-foot">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => dismissAvailableUpdate()}
              >
                Daha Sonra
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => void confirmAndDownloadUpdate()}
              >
                {isError ? "Tekrar Dene" : "Şimdi Güncelle"}
              </Button>
            </footer>
          )}
        </section>
      </main>
    </div>
  );
}
