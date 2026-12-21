import { useEffect, useRef, useState } from "react";
import { Button, LogoLoader } from "@malik/ui";
import { cloudSync } from "../core/cloudSync";

/** Masaüstü uygulaması harici tarayıcıda Google girişi açtığında çalışan OAuth köprü ekranı. */
export function DesktopBrowserAuthBridge({ authState }: { authState: string }) {
  const [phase, setPhase] = useState<"redirecting" | "fallback" | "working" | "done" | "error">(
    "redirecting"
  );
  const [errorText, setErrorText] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const idToken = hashParams.get("id_token") ?? "";
    const accessToken = hashParams.get("access_token") ?? "";

    // 1) Same-origin Firebase Hosting köprüsünden token ile dönüldüyse doğrudan masaüstüne ilet
    if (idToken || accessToken) {
      // Fragment'i adres çubuğundan anında temizle
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
      void (async () => {
        try {
          const resp = await fetch("/__desktop_auth_callback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ state: authState, idToken, accessToken })
          });
          if (!resp.ok) {
            setPhase("error");
            setErrorText("Masaüstü uygulamasına kimlik bilgisi iletilemedi.");
            return;
          }
          setPhase("done");
          window.setTimeout(() => {
            try {
              window.close();
            } catch {
              // Tarayıcı otomatik kapatmayı engelleyebilir
            }
          }, 700);
        } catch (err) {
          setPhase("error");
          setErrorText(err instanceof Error ? err.message : "Oturum aktarılamadı.");
        }
      })();
      return;
    }

    // 2) İlk açılış: Chrome üçüncü taraf depolama kısıtını aşmak için
    //    same-origin Firebase Hosting (/desktop-auth.html) üzerinden doğrudan Google'a yönlendir
    const authDomain = cloudSync.getAuthDomain();
    if (authDomain) {
      const port = window.location.port || "41731";
      const target = `https://${authDomain}/desktop-auth.html?state=${encodeURIComponent(authState)}&port=${encodeURIComponent(port)}`;
      window.location.replace(target);
      return;
    }

    // authDomain okunamazsa yedek popup ekranını göster
    setPhase("fallback");
  }, [authState]);

  async function handlePopupFallback() {
    setPhase("working");
    setErrorText(null);
    const res = await cloudSync.completeDesktopBrowserPopupAuth(authState);
    if (res.ok) {
      setPhase("done");
      window.setTimeout(() => {
        try {
          window.close();
        } catch {
          // Tarayıcı otomatik kapatmayı engelleyebilir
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
          <header className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <span className="auth-gate-logo">
                <LogoLoader size={28} inline loop label="Malik Ecosystem" />
              </span>
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Masaüstü Oturumu</span>
              </div>
            </div>
          </header>

          <div className="auth-gate-body">
            <div className="auth-gate-heading">
              <span className="auth-gate-kicker">GOOGLE OTURUMU</span>
              <h1 className="auth-gate-title">
                {phase === "done"
                  ? "Giriş tamamlandı"
                  : phase === "redirecting"
                    ? "Google'a yönlendiriliyor..."
                    : "Google hesabını seç"}
              </h1>
              <p className="auth-gate-desc">
                {phase === "done"
                  ? "Oturumun masaüstü uygulamasına aktarıldı. Bu sekmeyi kapatabilirsin."
                  : phase === "redirecting"
                    ? "Hesap seçme ekranı açılıyor, lütfen bekle."
                    : "Tarayıcı yönlendirmesi tamamlanamadı. Aşağıdan Google ile devam edebilirsin."}
              </p>
            </div>

            {errorText && (
              <div className="auth-gate-error" role="alert">
                {errorText}
              </div>
            )}

            {(phase === "fallback" || phase === "working" || phase === "error") && (
              <Button
                variant="primary"
                size="md"
                loading={phase === "working"}
                onClick={() => void handlePopupFallback()}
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
