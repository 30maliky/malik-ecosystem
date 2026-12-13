import { useState, type MouseEvent } from "react";
import { Moon, ShieldCheck, Sun } from "lucide-react";
import type { ThemeMode } from "@malik/shared";
import { Button, Textarea } from "@malik/ui";
import { cloudSync, useCloudSyncState } from "../../core/cloudSync";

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

  return (
    <div className="auth-gate-shell">
      <div className="auth-gate-topbar">
        <button
          type="button"
          className="icon-btn theme-toggle-btn"
          onClick={onToggleTheme}
          aria-label={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
        >
          {theme === "light" ? (
            <Sun size={18} strokeWidth={1.7} aria-hidden="true" />
          ) : (
            <Moon size={18} strokeWidth={1.7} aria-hidden="true" />
          )}
        </button>
      </div>

      <main className="auth-gate-main">
        <section className="panel auth-gate-card" aria-label="Kullanıcı girişi">
          <div className="auth-gate-brand">
            <img
              src="./logo-circle.png"
              alt="Malik Ecosystem"
              className="auth-gate-logo"
              width={52}
              height={52}
            />
            <span className="auth-gate-kicker">MALIK ECOSYSTEM</span>
            <h1 className="auth-gate-title">Devam etmek için giriş yap</h1>
            <p className="auth-gate-desc">
              Tüm verilerin ve çalışma ilerlemen Firebase bulutunda saklanır. Masaüstü ve telefonun
              anlık olarak eşitlenmesi için Google hesabınla oturum aç.
            </p>
          </div>

          {displayError && (
            <div className="auth-gate-error" role="alert">
              {displayError}
            </div>
          )}

          {cloud.configured ? (
            <div className="auth-gate-actions">
              <button
                type="button"
                className="google-signin-btn"
                disabled={busy || cloud.status === "connecting"}
                onClick={() => void handleGoogleSignIn()}
              >
                <span className="google-signin-icon">
                  <GoogleMark />
                </span>
                <span className="google-signin-label">
                  {busy || cloud.status === "connecting"
                    ? "Google ile bağlanılıyor..."
                    : "Google ile Giriş Yap"}
                </span>
              </button>

              <div className="auth-gate-foot">
                <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Oturumun kalıcı olarak saklanır · Yalnızca sana özel bulut erişimi</span>
              </div>
            </div>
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
        </section>
      </main>
    </div>
  );
}
