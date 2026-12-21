import { LogoLoader } from "@malik/ui";
import {
  confirmAndDownloadUpdate,
  dismissAvailableUpdate,
  type MobileOtaState
} from "../lib/mobileOta";

/** Mobil OTA ve masaüstü güncelleme indirilirken / onay beklerken gösterilen tam ekran kapı. */
export function MobileOtaGateView({ ota }: { ota: MobileOtaState }) {
  const isAvailable = ota.phase === "available";
  const isDownloading = ota.phase === "downloading";
  const isApplying = ota.phase === "applying";
  const isError = ota.phase === "error";

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-grid-bg" aria-hidden="true" />
      <main className="auth-gate-main">
        <section className="panel auth-gate-card" aria-live="polite">
          <header className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <span className="auth-gate-logo">
                <LogoLoader size={30} inline loop label="Malik Ecosystem" />
              </span>
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Güncelleme Merkezi</span>
              </div>
            </div>
            {ota.version && <span className="auth-gate-foot-ver">{ota.version}</span>}
          </header>

          <div className="auth-gate-body">
            <div className="auth-gate-heading">
              <span className={`auth-gate-kicker${isError ? " is-error" : ""}`}>
                {isError
                  ? "GÜNCELLEME HATASI"
                  : isAvailable
                    ? "YENİ SÜRÜM MEVCUT"
                    : isApplying
                      ? "UYGULANIYOR"
                      : isDownloading
                        ? "İNDİRİLİYOR"
                        : "KONTROL EDİLİYOR"}
              </span>
              <h1 className="auth-gate-title">
                {isError
                  ? "Güncelleme uygulanamadı"
                  : isAvailable
                    ? "Yeni güncelleme hazır"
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
                    ? "Onay verdiğinde güncelleme indirilip otomatik olarak uygulanacak."
                    : isDownloading
                      ? "Güncelleme tamamlanınca uygulama otomatik olarak yenilenecek."
                      : isApplying
                        ? "Yeni sürüm uygulanıyor, lütfen bekle."
                        : "En güncel ekosistem sürümü doğrulanıyor..."}
              </p>
              {isError && ota.error && (
                <div className="ota-error-box" role="alert">
                  <span className="ota-error-label">HATA DETAYI</span>
                  <p className="ota-error-text">{ota.error}</p>
                </div>
              )}
              {ota.notes && (isAvailable || isDownloading || isApplying) && (
                <div className="ota-notes">
                  <span className="ota-notes-label">YENİLİKLER</span>
                  <p className="ota-notes-text">{ota.notes}</p>
                </div>
              )}
            </div>

            {isError ? (
              <div className="ota-actions">
                <button
                  type="button"
                  className="ota-btn-primary"
                  onClick={() => void confirmAndDownloadUpdate()}
                >
                  Tekrar Dene
                </button>
                <button
                  type="button"
                  className="ota-btn-secondary"
                  onClick={() => dismissAvailableUpdate()}
                >
                  Daha Sonra
                </button>
              </div>
            ) : isAvailable ? (
              <div className="ota-actions">
                <button
                  type="button"
                  className="ota-btn-primary"
                  onClick={() => void confirmAndDownloadUpdate()}
                >
                  Şimdi Güncelle
                </button>
                <button
                  type="button"
                  className="ota-btn-secondary"
                  onClick={() => dismissAvailableUpdate()}
                >
                  Daha Sonra
                </button>
              </div>
            ) : (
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
                          : "OTA paketi indiriliyor"
                        : "Sunucu kontrol ediliyor"}
                  </span>
                  {(isDownloading || isApplying) && (
                    <span className="ota-progress-pct">%{ota.percent}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
