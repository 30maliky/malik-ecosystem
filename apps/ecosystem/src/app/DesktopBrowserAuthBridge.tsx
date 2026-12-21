import { useState } from "react";
import { Button } from "@malik/ui";
import { BrandMark } from "../components/brand/BrandMark";
import { cloudSync } from "../core/cloudSync";

/** Masaüstü uygulaması harici tarayıcıda Google girişi açtığında çalışan OAuth köprü ekranı. */
export function DesktopBrowserAuthBridge({ authState }: { authState: string }) {
  const [phase, setPhase] = useState<"idle" | "working" | "done" | "error">("idle");
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleContinue() {
    setPhase("working");
    setErrorText(null);
    const res = await cloudSync.completeDesktopBrowserPopupAuth(authState);
    if (res.ok) {
      setPhase("done");
      window.setTimeout(() => {
        try {
          window.close();
        } catch {
          // Browser may block programmatic close
        }
      }, 700);
    } else {
      setPhase("error");
      setErrorText(res.error ?? "Google girişi tamamlanamadı.");
    }
  }

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-grid-bg" aria-hidden="true" />
      <main className="auth-gate-main">
        <section className="panel auth-gate-card">
          <div className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <BrandMark size={38} className="auth-gate-logo" />
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Masaüstü Oturumu</span>
              </div>
            </div>
          </div>
          <div className="auth-gate-body">
            <div className="auth-gate-heading">
              <span className="auth-gate-kicker">CHROME · GOOGLE OTURUMU</span>
              <h1 className="auth-gate-title">
                {phase === "done" ? "Giriş tamamlandı" : "Google hesabını seç"}
              </h1>
              <p className="auth-gate-desc">
                {phase === "done"
                  ? "Oturumun masaüstü uygulamasına aktarıldı. Bu sekmeyi kapatabilirsin."
                  : "Tarayıcında açık olan Google hesabını seçtiğinde Malik Ecosystem otomatik olarak açılacak."}
              </p>
            </div>
            {errorText && (
              <div className="auth-gate-error" role="alert">
                {errorText}
              </div>
            )}
            {phase !== "done" && (
              <Button
                variant="primary"
                size="md"
                loading={phase === "working"}
                onClick={() => void handleContinue()}
              >
                {phase === "working" ? "Google bekleniyor..." : "Google ile Devam Et"}
              </Button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
