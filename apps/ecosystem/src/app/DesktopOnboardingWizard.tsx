import { useState, type MouseEvent } from "react";
import { ArrowRight, Check, Loader2, Moon, Sun } from "lucide-react";
import type { ThemeMode } from "@malik/shared";
import { Button, Switch, useConfirm } from "@malik/ui";
import { cloudSync, useCloudSyncState } from "../core/cloudSync";
import { ecosystemServices } from "../core/services";
import { loadGymCatalogue } from "../apps/gym/catalogue";
import { loadFarscaCurriculumAuto } from "../apps/farsca/curriculumLoader";
import type { ClientRuntime } from "../lib/runtime";

export interface DesktopOnboardingWizardProps {
  runtimeKind: ClientRuntime["kind"];
  theme: ThemeMode;
  onToggleTheme: (event: MouseEvent<HTMLButtonElement>) => void;
  onComplete: () => void;
  previewMode?: boolean;
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

export function DesktopOnboardingWizard({
  runtimeKind,
  theme,
  onToggleTheme,
  onComplete,
  previewMode = false
}: DesktopOnboardingWizardProps) {
  const cloud = useCloudSyncState();
  const confirm = useConfirm();
  const isDesktop = runtimeKind === "desktop";

  const [previewSignedIn, setPreviewSignedIn] = useState(false);
  const isSignedIn = previewMode ? previewSignedIn : Boolean(cloud.userUid);

  const [signingIn, setSigningIn] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installLabel, setInstallLabel] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  // Desktop-only OS options
  const [desktopShortcut, setDesktopShortcut] = useState(true);
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [closeToTray, setCloseToTray] = useState(true);

  async function handleGoogleSignIn() {
    setLocalError(null);
    if (previewMode) {
      setPreviewSignedIn(true);
      return;
    }
    setSigningIn(true);
    const res = await cloudSync.signInWithGoogle();
    setSigningIn(false);
    if (!res.ok && res.error) {
      setLocalError(res.error);
    }
  }

  async function handleCancel() {
    if (isDesktop) {
      const ok = await confirm({
        title: "Kurulumdan vazgeçilsin mi?",
        description: "Uygulama kendini bilgisayardan tamamen kaldıracaktır.",
        confirmLabel: "Vazgeç ve Kaldır",
        cancelLabel: "Geri Dön"
      });
      if (!ok) return;
      if (previewMode) {
        setPreviewSignedIn(false);
        return;
      }
      const res = await window.malikDesktop?.system?.uninstallSelf?.();
      if (res && !res.ok && res.error) {
        setLocalError(res.error);
      }
      return;
    }

    // Mobile / Web: sign out if signed in
    if (previewMode) {
      setPreviewSignedIn(false);
      return;
    }
    if (cloud.userUid) {
      await cloudSync.signOut();
    }
  }

  async function handleStartInstall() {
    if (!isSignedIn || installing) return;
    setLocalError(null);
    setInstalling(true);

    try {
      setInstallLabel("Tercihler uygulanıyor...");
      if (!previewMode) {
        await ecosystemServices.db.setPref("theme", theme);
        if (isDesktop) {
          await window.malikDesktop?.system?.setDesktopShortcut?.(desktopShortcut);
          await window.malikDesktop?.system?.setAutoLaunch?.(autoLaunch);
          await window.malikDesktop?.system?.setCloseToTray?.(closeToTray);
        }
      } else {
        await new Promise((r) => setTimeout(r, 450));
      }

      setInstallLabel("Çevrimdışı içerikler hazırlanıyor...");
      if (!previewMode) {
        await Promise.all([
          loadGymCatalogue().catch(() => []),
          loadFarscaCurriculumAuto().catch(() => null)
        ]);
        await ecosystemServices.db.setPref("onboarding-done", true);
      } else {
        await new Promise((r) => setTimeout(r, 600));
      }

      setInstallLabel("Hazır");
      window.setTimeout(() => {
        onComplete();
      }, 350);
    } catch (err) {
      setInstalling(false);
      setInstallLabel("");
      setLocalError(err instanceof Error ? err.message : "Kurulum tamamlanamadı.");
    }
  }

  const displayError = localError || cloud.error;
  const isAuthBusy = signingIn || cloud.status === "connecting";

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-grid-bg" aria-hidden="true" />

      <main className="auth-gate-main onboarding-main">
        <section className="panel auth-gate-card onboarding-card" aria-label="Malik Ecosystem Kurulumu">
          {/* Header: official logo-circle.png + theme toggle */}
          <header className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <img
                src="./logo-circle.png"
                alt="Malik Ecosystem"
                width={36}
                height={36}
                className="onboarding-logo-img"
              />
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Kurulum</span>
              </div>
            </div>

            <button
              type="button"
              className="icon-btn theme-toggle-btn auth-gate-theme-btn"
              onClick={onToggleTheme}
              aria-label={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
            >
              {theme === "light" ? (
                <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </header>

          {/* Body */}
          <div className="auth-gate-body onboarding-body">
            <div className="auth-gate-heading">
              <h1 className="auth-gate-title">
                {installing
                  ? "Kuruluyor..."
                  : isSignedIn
                    ? "Kuruluma hazır"
                    : "Google ile giriş yap"}
              </h1>
              <p className="auth-gate-desc">
                {installing
                  ? installLabel
                  : isSignedIn
                    ? isDesktop
                      ? "Tercihlerini seçip kurulumu başlatabilirsin."
                      : "Hesabın doğrulandı. Kurulumu başlatabilirsin."
                    : "Devam etmek için yetkili Google hesabınla oturum aç."}
              </p>
            </div>

            {displayError && (
              <div className="auth-gate-error" role="alert">
                {displayError}
              </div>
            )}

            {installing ? (
              <div className="onboarding-progress-box" aria-live="polite">
                <Loader2 size={18} className="spin" />
                <span>{installLabel}</span>
              </div>
            ) : !isSignedIn ? (
              <button
                type="button"
                className="google-signin-btn"
                disabled={isAuthBusy}
                onClick={() => void handleGoogleSignIn()}
              >
                <span className="google-signin-btn-icon">
                  {isAuthBusy ? (
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                  ) : (
                    <GoogleMark />
                  )}
                </span>
                <span className="google-signin-btn-text">
                  {isAuthBusy ? "Doğrulanıyor..." : "Google ile Giriş Yap"}
                </span>
                <ArrowRight size={16} strokeWidth={1.9} className="google-signin-btn-arrow" />
              </button>
            ) : (
              <>
                <div className="onboarding-account-pill">
                  <span className="onboarding-account-check">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                  <span className="onboarding-account-email">
                    {cloud.userEmail ?? "Yetkili hesap doğrulandı"}
                  </span>
                </div>

                {isDesktop && (
                  <div className="onboarding-prefs">
                    <div className="onboarding-pref-row">
                      <Switch
                        label="Masaüstü kısayolu"
                        checked={desktopShortcut}
                        onChange={setDesktopShortcut}
                      />
                    </div>
                    <div className="onboarding-pref-row">
                      <Switch
                        label="PC açılınca otomatik başlat"
                        checked={autoLaunch}
                        onChange={setAutoLaunch}
                      />
                    </div>
                    <div className="onboarding-pref-row">
                      <Switch
                        label="Kapatınca sistem tepsisinde çalış"
                        checked={closeToTray}
                        onChange={setCloseToTray}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Clean Footer: Left = Vazgeç, Right = Kurulumu Başlat */}
          <footer className="onboarding-footer">
            <Button
              variant="ghost"
              size="sm"
              disabled={installing}
              onClick={() => void handleCancel()}
            >
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!isSignedIn || installing}
              onClick={() => void handleStartInstall()}
            >
              {installing ? "Kuruluyor..." : "Kurulumu Başlat"}
            </Button>
          </footer>
        </section>
      </main>
    </div>
  );
}
