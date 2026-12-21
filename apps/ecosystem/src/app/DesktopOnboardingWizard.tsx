import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ArrowRight, Loader2, Moon, Sun } from "lucide-react";
import type { ThemeMode } from "@malik/shared";
import { Button, LogoLoader, SettingsList, SettingsRow, useConfirm } from "@malik/ui";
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
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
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

function InlinePillSwitch({
  label,
  checked,
  onChange
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`onboarding-switch${checked ? " is-checked" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="onboarding-switch-thumb" aria-hidden="true" />
    </button>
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
  const [previewDevice, setPreviewDevice] = useState<"pc" | "mobile">("pc");
  const [previewState, setPreviewState] = useState<"signin" | "ready" | "installing">("signin");
  const isDesktop = previewMode ? previewDevice === "pc" : runtimeKind === "desktop";
  const isSignedIn = previewMode ? previewState !== "signin" : Boolean(cloud.userUid);

  const [signingIn, setSigningIn] = useState(false);
  const [installingLocal, setInstallingLocal] = useState(false);
  const installing = previewMode ? previewState === "installing" : installingLocal;
  const [installLabel, setInstallLabel] = useState("Tercihler uygulanıyor ve çevrimdışı içerikler hazırlanıyor...");
  const [localError, setLocalError] = useState<string | null>(null);
  const surfaceRef = useRef<HTMLElement | null>(null);

  // Desktop-only OS options
  const [desktopShortcut, setDesktopShortcut] = useState(true);
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [closeToTray, setCloseToTray] = useState(true);

  // Dynamically fit Desktop onboarding window height to exact rendered content (zero scrollbar, zero clipping)
  useEffect(() => {
    if (previewMode || runtimeKind !== "desktop") return;
    const el = surfaceRef.current;
    if (!el) return;

    let lastSent = 0;
    const syncHeight = () => {
      const measured = Math.ceil(Math.max(el.scrollHeight, el.getBoundingClientRect().height));
      if (measured > 0 && Math.abs(measured - lastSent) > 1) {
        lastSent = measured;
        void window.malikDesktop?.window?.setCompactMode?.(true, measured);
      }
    };

    syncHeight();
    const rafId = window.requestAnimationFrame(syncHeight);
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [installing, isSignedIn, localError, cloud.error, previewMode, runtimeKind]);

  async function handleGoogleSignIn() {
    setLocalError(null);
    if (previewMode) {
      setPreviewState("ready");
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
    if (previewMode) {
      setPreviewState("signin");
      return;
    }

    if (runtimeKind === "desktop") {
      const ok = await confirm({
        title: "Kurulumdan vazgeçilsin mi?",
        description: "Uygulama kendini bilgisayardan tamamen kaldıracaktır.",
        confirmLabel: "Vazgeç ve Kaldır",
        cancelLabel: "Geri Dön"
      });
      if (!ok) return;
      const res = await window.malikDesktop?.system?.uninstallSelf?.();
      if (res && !res.ok && res.error) {
        setLocalError(res.error);
      }
      return;
    }

    if (cloud.userUid) {
      await cloudSync.signOut();
    }
  }

  async function handleStartInstall() {
    if (!isSignedIn || installing) return;
    setLocalError(null);
    if (previewMode) {
      setInstallLabel("Tercihler uygulanıyor ve çevrimdışı içerikler hazırlanıyor...");
      setPreviewState("installing");
      return;
    }
    setInstallingLocal(true);

    try {
      setInstallLabel("Tercihler uygulanıyor...");
      await ecosystemServices.db.setPref("theme", theme);
      if (runtimeKind === "desktop") {
        await window.malikDesktop?.system?.setDesktopShortcut?.(desktopShortcut);
        await window.malikDesktop?.system?.setAutoLaunch?.(autoLaunch);
        await window.malikDesktop?.system?.setCloseToTray?.(closeToTray);
      }

      setInstallLabel("Çevrimdışı içerikler hazırlanıyor...");
      await Promise.all([
        loadGymCatalogue().catch(() => []),
        loadFarscaCurriculumAuto().catch(() => null)
      ]);
      await ecosystemServices.db.setPref("onboarding-done", true);

      setInstallLabel("Hazır");
      if (runtimeKind === "desktop") {
        await window.malikDesktop?.window?.setCompactMode?.(false);
      }
      window.setTimeout(() => {
        onComplete();
      }, 350);
    } catch (err) {
      setInstallingLocal(false);
      setInstallLabel("");
      setLocalError(err instanceof Error ? err.message : "Kurulum tamamlanamadı.");
    }
  }

  const displayError = localError || cloud.error;
  const isAuthBusy = signingIn || cloud.status === "connecting";
  const isDesktopCompact = runtimeKind === "desktop" && !previewMode;

  return (
    <div className={`onboarding-shell${isDesktopCompact ? " is-desktop-compact" : ""}`}>
      <div className={`onboarding-stack${previewMode && previewDevice === "mobile" ? " is-preview-mobile" : ""}`}>
        {previewMode && (
          <div className="onboarding-preview-switcher" role="tablist" aria-label="Önizleme durumları">
            <button
              type="button"
              className={`onboarding-preview-tab${previewDevice === "pc" ? " is-active" : ""}`}
              onClick={() => setPreviewDevice("pc")}
            >
              PC
            </button>
            <button
              type="button"
              className={`onboarding-preview-tab${previewDevice === "mobile" ? " is-active" : ""}`}
              onClick={() => setPreviewDevice("mobile")}
            >
              Telefon
            </button>
            <span className="onboarding-preview-sep" aria-hidden="true" />
            {(
              [
                { id: "signin", label: "Giriş" },
                { id: "ready", label: "Hazır" },
                { id: "installing", label: "Kuruluyor" }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={previewState === tab.id}
                className={`onboarding-preview-tab${previewState === tab.id ? " is-active" : ""}`}
                onClick={() => {
                  setLocalError(null);
                  setPreviewState(tab.id);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
        <main ref={surfaceRef} className="onboarding-surface" aria-label="Malik Ecosystem Kurulumu">
        {/* TOP BAND: Continuous animated LogoLoader + brand + Lucide theme button */}
        <header className="onboarding-band-top">
          <div className="onboarding-brand">
            <span className="onboarding-logo-wrap">
              <LogoLoader
                size={26}
                inline
                loop
                label="Malik Ecosystem"
              />
            </span>
            <div className="onboarding-brand-copy">
              <span className="onboarding-brand-name">Malik Ecosystem</span>
            </div>
          </div>

          <button
            type="button"
            className="onboarding-theme-btn"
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

        {/* MIDDLE BAND: Auth / Ready Preferences / Installing Progress */}
        <section className="onboarding-band-mid">
          <div className="onboarding-heading">
            <h1 className="onboarding-title">
              {installing
                ? "Kuruluyor..."
                : isSignedIn
                  ? "Kuruluma hazır"
                  : "Google ile giriş yap"}
            </h1>
            {installing ? (
              <p className="onboarding-desc">{installLabel}</p>
            ) : !isSignedIn ? (
              <p className="onboarding-desc">
                Devam etmek için yetkili Google hesabınla oturum aç.
              </p>
            ) : (
              <div className="onboarding-account-line">
                <span className="onboarding-account-dot" aria-hidden="true" />
                <span className="onboarding-account-email">
                  {cloud.userEmail ?? "30maliky@gmail.com"}
                </span>
              </div>
            )}
          </div>

          {displayError && (
            <p className="onboarding-error" role="alert">
              {displayError}
            </p>
          )}

          {installing ? (
            <div className="onboarding-bar-track" aria-live="polite">
              <div className="onboarding-bar-fill" />
            </div>
          ) : !isSignedIn ? (
            <button
              type="button"
              className="google-signin-btn"
              disabled={isAuthBusy}
              onClick={() => void handleGoogleSignIn()}
            >
              <span className="google-signin-left">
                {isAuthBusy ? (
                  <Loader2 size={17} className="spin" aria-hidden="true" />
                ) : (
                  <GoogleMark />
                )}
                <span>{isAuthBusy ? "Doğrulanıyor..." : "Google ile Giriş Yap"}</span>
              </span>
              <ArrowRight
                size={15}
                strokeWidth={1.9}
                className="google-signin-arrow"
                aria-hidden="true"
              />
            </button>
          ) : isDesktop ? (
            <SettingsList className="onboarding-settings-list">
              <SettingsRow
                label="Masaüstü kısayolu"
                description="Masaüstüne uygulama simgesi ekle"
                control={
                  <InlinePillSwitch
                    label="Masaüstü kısayolu"
                    checked={desktopShortcut}
                    onChange={setDesktopShortcut}
                  />
                }
              />
              <SettingsRow
                label="PC açılınca başlat"
                description="Oturum açıldığında hazır beklesin"
                control={
                  <InlinePillSwitch
                    label="PC açılınca başlat"
                    checked={autoLaunch}
                    onChange={setAutoLaunch}
                  />
                }
              />
              <SettingsRow
                label="Sistem tepsisinde çalış"
                description="X ile kapatınca arka planda kalsın"
                control={
                  <InlinePillSwitch
                    label="Sistem tepsisinde çalış"
                    checked={closeToTray}
                    onChange={setCloseToTray}
                  />
                }
              />
            </SettingsList>
          ) : null}
        </section>

        {/* BOTTOM BAND: Desktop = Vazgeç (uninstall); Mobile = hidden before sign-in, Çıkış Yap after sign-in */}
        <footer className="onboarding-band-bot">
          {isDesktop ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={installing}
              onClick={() => void handleCancel()}
            >
              Vazgeç
            </Button>
          ) : isSignedIn ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={installing}
              onClick={() => void handleCancel()}
            >
              Çıkış Yap
            </Button>
          ) : (
            <span />
          )}
          <Button
            variant="primary"
            size="md"
            disabled={!isSignedIn || installing}
            onClick={() => void handleStartInstall()}
          >
            {installing ? "Kuruluyor..." : "Kurulumu Başlat"}
          </Button>
        </footer>
      </main>
      </div>
    </div>
  );
}
