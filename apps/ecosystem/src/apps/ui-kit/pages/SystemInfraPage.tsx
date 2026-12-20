import { useState } from "react";
import { Button, LogoLoader, Scroll } from "@malik/ui";
import { CodeSnippet } from "../CodeSnippet";
import "../ui-kit.css";

const SCROLL_LINES = Array.from({ length: 18 }, (_, i) => ({
  id: i + 1,
  label: `Kayıt Satırı #${String(i + 1).padStart(2, "0")}`,
  detail: "0px genişlik kaplayan özel overlay kaydırma çubuğu"
}));

export function SystemInfraPage() {
  const [fullscreenLogo, setFullscreenLogo] = useState(false);

  return (
    <div className="uk-page">
      <header className="uk-head">
        <div className="uk-head-copy">
          <span className="uk-kicker">06 · SİSTEM ALTYAPISI</span>
          <h1 className="uk-title">Altyapı &amp; Geçişler</h1>
          <p className="uk-lead">
            Sayfa bileşenlerinden ayrı olarak ekosistemin kabuğunda (Shell) tek noktadan çalışan
            marka yükleyicisi, komut paleti ve özel kaydırma altyapısı.
          </p>
        </div>
        <div className="uk-head-meta">
          <span className="uk-meta-chip">LogoLoader</span>
          <span className="uk-meta-chip">CommandPalette</span>
          <span className="uk-meta-chip">Scroll</span>
        </div>
      </header>

      {/* 1. LogoLoader & CommandPalette Split */}
      <section className="uk-section" aria-label="LogoLoader ve CommandPalette">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">LogoLoader &amp; CommandPalette</h2>
            <p className="uk-section-desc">
              Uygulama açılış/geçiş animasyonu ve ekosistem genelinde <code>Ctrl+K</code> ile
              çalışan hızlı komut paleti.
            </p>
          </div>
        </div>

        <div className="uk-split">
          <div className="uk-split-col" style={{ alignItems: "stretch" }}>
            <span className="uk-split-label">LogoLoader (Simetrik Marka Animasyonu)</span>
            <p className="uk-split-sub">
              M'nin tam orta ucundan iki yana simetrik çizilir; Hub ↔ Uygulama geçişlerinde otomatik
              çalışır.
            </p>
            <div className="uikit-loader-stage" style={{ minHeight: "120px" }}>
              <LogoLoader size={70} loop inline />
            </div>
            <div>
              <Button variant="secondary" size="sm" onClick={() => setFullscreenLogo(true)}>
                Tam Ekran Geçişi Test Et
              </Button>
            </div>
          </div>

          <div className="uk-split-col" style={{ alignItems: "stretch" }}>
            <span className="uk-split-label">CommandPalette (Ctrl+K)</span>
            <p className="uk-split-sub">
              Kayıtlı tüm uygulamaları, sayfaları ve sistem komutlarını otomatik indeksler. Yeni bir
              uygulama eklendiğinde ekstra kod yazmadan burada belirir.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  window.dispatchEvent(
                    new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })
                  );
                }}
              >
                Komut Paletini Aç
              </Button>
              <kbd className="ui-tooltip-kbd">Ctrl+K</kbd>
            </div>
          </div>
        </div>
        <CodeSnippet
          code={`<LogoLoader size={70} loop inline />
<CommandPalette open={open} onClose={() => setOpen(false)} items={commands} />`}
        />
      </section>

      {/* 2. Scroll */}
      <section className="uk-section" aria-label="Scroll kaydırma altyapısı">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Scroll</h2>
            <p className="uk-section-desc">
              Hem tam sayfa (<code>mode=&quot;window&quot;</code>) hem kutu içi (<code>mode=&quot;box&quot;</code>)
              kullanım için tek birleşik özel kaydırma çubuğu.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <div
            style={{
              border: "1px solid var(--border)",
              borderRadius: "10px",
              background: "var(--surface-elevated)",
              height: "200px",
              overflow: "hidden"
            }}
          >
            <Scroll className="uk-scroll-demo">
              <div>
                {SCROLL_LINES.map((row) => (
                  <div
                    key={row.id}
                    style={{
                      padding: "9px 14px",
                      borderBottom: "1px solid var(--border)",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "12px",
                      fontSize: "0.8rem"
                    }}
                  >
                    <strong style={{ color: "var(--text)" }}>{row.label}</strong>
                    <span style={{ color: "var(--text-muted)" }}>{row.detail}</span>
                  </div>
                ))}
              </div>
            </Scroll>
          </div>
        </div>
        <CodeSnippet
          code={`<Scroll mode="window" />
<Scroll className="my-scroll-box">
  <div>Uzun içerik...</div>
</Scroll>`}
        />
      </section>

      {fullscreenLogo && (
        <div
          className="app-boot-splash"
          style={{ cursor: "pointer" }}
          onClick={() => setFullscreenLogo(false)}
        >
          <LogoLoader
            size={108}
            loop={false}
            onComplete={() => setTimeout(() => setFullscreenLogo(false), 320)}
          />
        </div>
      )}
    </div>
  );
}
