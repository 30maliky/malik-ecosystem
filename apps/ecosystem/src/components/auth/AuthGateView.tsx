import { useState, type MouseEvent } from "react";
import { ArrowRight, Cloud, Lock, Moon, RefreshCw, Sun } from "lucide-react";
import type { ThemeMode } from "@malik/shared";
import { Button, Textarea } from "@malik/ui";
import { cloudSync, useCloudSyncState } from "../../core/cloudSync";
import { APP_VERSION } from "../../lib/updater";

interface AuthGateViewProps {
  theme: ThemeMode;
  onToggleTheme: (event: MouseEvent<HTMLButtonElement>) => void;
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

export function AuthGateView({ theme, onToggleTheme }: AuthGateViewProps) {
  const cloud = useCloudSyncState();
  const [busy, setBusy] = useState(false);
  const [configInput, setConfigInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    setBusy(true);
    setLocalError(null);
    const res = await cloudSync.signInWithGoogle();
    setBusy(false);
    if (!res.ok && res.error) {
      setLocalError(res.error);
    }
  }

  async function handleSaveConfig() {
    setBusy(true);
    setLocalError(null);
    const res = await cloudSync.saveConfig(configInput);
    setBusy(false);
    if (!res.ok && res.error) {
      setLocalError(res.error);
    } else {
      setConfigInput("");
    }
  }

  const displayError = localError || cloud.error;
  const isWorking = busy || cloud.status === "connecting";

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-grid-bg" aria-hidden="true" />

      <main className="auth-gate-main">
        <section className="panel auth-gate-card" aria-label="Kullanıcı girişi">
          {/* Segmented Architectural Card Header */}
          <header className="auth-gate-head">
            <div className="auth-gate-head-brand">
              <img
                src="./logo-circle.png"
                alt="Malik Ecosystem"
                className="auth-gate-logo"
                width={32}
                height={32}
              />
              <div className="auth-gate-head-copy">
                <span className="auth-gate-brand-name">Malik Ecosystem</span>
                <span className="auth-gate-brand-sub">Kişisel Çalışma Alanı</span>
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

          {/* Main Action Body */}
          <div className="auth-gate-body">
            <div className="auth-gate-heading">
              <span className="auth-gate-kicker">BULUT OTURUMU</span>
              <h1 className="auth-gate-title">Ekosistemine bağlan</h1>
              <p className="auth-gate-desc">
                Tüm ilerlemen, kartların ve tercihlerin Firebase üzerinde saklanır; masaüstü ve
                telefonun anlık eşitlenir.
              </p>
            </div>

            {displayError && (
              <div className="auth-gate-error" role="alert">
                {displayError}
              </div>
            )}

            {cloud.configured ? (
              <button
                type="button"
                className="google-signin-btn"
                disabled={isWorking}
                onClick={() => void handleGoogleSignIn()}
              >
                <span className="google-signin-left">
                  <GoogleMark />
                  <span>{isWorking ? "Tarayıcıda Google açılıyor..." : "Google ile Giriş Yap"}</span>
                </span>
                <ArrowRight size={16} strokeWidth={1.8} className="google-signin-arrow" aria-hidden="true" />
              </button>
            ) : (
              <div className="auth-gate-config">
                <Textarea
                  rows={5}
                  value={configInput}
                  onChange={(e) => setConfigInput(e.target.value)}
                  placeholder={'Firebase yapılandırması bulunamadı. firebaseConfig JSON nesnesini yapıştır:\n{\n  "apiKey": "...",\n  "authDomain": "...",\n  "projectId": "...",\n  "appId": "..."\n}'}
                  aria-label="Firebase yapılandırması"
                />
                <Button
                  variant="primary"
                  size="md"
                  loading={busy}
                  onClick={() => void handleSaveConfig()}
                >
                  Firebase Yapılandırmasını Kaydet
                </Button>
              </div>
            )}
          </div>

          {/* 2-Column Architectural Feature Strip */}
          <div className="auth-gate-pillars">
            <div className="auth-gate-pillar">
              <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
              <div>
                <strong>Anlık Senkron</strong>
                <span>Telefon &amp; Masaüstü</span>
              </div>
            </div>
            <div className="auth-gate-pillar">
              <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
              <div>
                <strong>Kalıcı Oturum</strong>
                <span>Sana özel bulut</span>
              </div>
            </div>
          </div>

          {/* Minimal Card Footer */}
          <footer className="auth-gate-foot">
            <span className="auth-gate-foot-item">
              <Cloud size={12} strokeWidth={1.75} aria-hidden="true" />
              <span>Firebase Firestore</span>
            </span>
            <span className="auth-gate-foot-ver">v{APP_VERSION}</span>
          </footer>
        </section>
      </main>
    </div>
  );
}
