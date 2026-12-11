import { useToast } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import "../ui-kit.css";

interface OverviewPageProps {
  ctx: AppRuntimeContext;
}

const SECTIONS = [
  {
    num: "01",
    route: "actions",
    title: "Buton & Aksiyon",
    desc: "Tıklanabilir aksiyon butonları, odak blurlu açılır menüler ve akıllı ipucu balonları.",
    components: ["Button", "DropdownMenu", "Tooltip"]
  },
  {
    num: "02",
    route: "inputs",
    title: "Girdi & Seçim",
    desc: "Metin, seçim, onay, sayısal, tarih/saat, etiket ve sürükle-bırak dosya kontrolleri.",
    components: ["Input", "Textarea", "Select", "MultiSelect", "Checkbox", "Radio", "DateInput", "Dropzone"]
  },
  {
    num: "03",
    route: "forms-prefs",
    title: "Form & Tercihler",
    desc: "Zod doğrulamalı form iskeleti, ayar satırları, kısayol kaydedici, renk paleti ve puanlama.",
    components: ["Form", "useZodForm", "SettingsList", "SettingsRow", "ShortcutRecorder", "ColorSwatches", "Rating"]
  },
  {
    num: "04",
    route: "overlays",
    title: "Pencere & Bildirim",
    desc: "Odak kilitli pencereler, tek satır asenkron onaylar ve 6 konumlu süreli bildirimler.",
    components: ["Modal", "useConfirm", "Toast"]
  },
  {
    num: "05",
    route: "data-layout",
    title: "Veri & Düzen",
    desc: "Veri tablosu, sekmeler, yol haritası, matematiksel ifadeler, özel terimler ve yerleşim primitifleri.",
    components: ["DataTable", "Tabs", "Accordion", "OutlineTree", "MathExpression", "SpecialTerm", "RichText"]
  },
  {
    num: "06",
    route: "system-infra",
    title: "Altyapı & Geçişler",
    desc: "Ekosistem kabuğunda çalışan marka yükleyicisi, Ctrl+K komut paleti ve özel kaydırma.",
    components: ["LogoLoader", "CommandPalette", "ScrollArea"]
  }
];

const COLOR_TOKENS = [
  { name: "Canvas", token: "--canvas", role: "Ana arka plan" },
  { name: "Surface", token: "--surface", role: "Panel & kart yüzeyi" },
  { name: "Elevated", token: "--surface-elevated", role: "Girdi & yükseltilmiş katman" },
  { name: "Border", token: "--border", role: "1px ince ayırıcı" },
  { name: "Accent", token: "--accent", role: "Marka vurgusu (%1 kuralı)" },
  { name: "Success", token: "--success", role: "Onay & tamamlandı" },
  { name: "Warning", token: "--warning", role: "Uyarı & tekrar gerekli" },
  { name: "Danger", token: "--danger", role: "Hata & silme aksiyonu" }
];

const TYPE_SPECIMENS = [
  {
    sample: "Başlık · Display",
    meta: "23px / 700",
    style: { fontSize: "1.18rem", fontWeight: 700, letterSpacing: "-0.02em", color: "var(--text)" }
  },
  {
    sample: "Bölüm Başlığı · Heading",
    meta: "15px / 650",
    style: { fontSize: "0.94rem", fontWeight: 650, letterSpacing: "-0.01em", color: "var(--text)" }
  },
  {
    sample: "Gövde metni ve okunabilir satır aralığı",
    meta: "14px / 400",
    style: { fontSize: "0.86rem", fontWeight: 400, color: "var(--text-secondary)" }
  },
  {
    sample: "Yardımcı açıklama ve ikincil bilgi",
    meta: "12px / 500",
    style: { fontSize: "0.76rem", fontWeight: 500, color: "var(--text-muted)" }
  },
  {
    sample: "var(--accent) · 1024px · Ctrl+K",
    meta: "Mono / 12px",
    style: {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: "0.76rem",
      color: "var(--accent-text)"
    }
  }
];

const ARCHITECTURE_SPECS = [
  { label: "Gölge Kuralı", value: "0px box-shadow" },
  { label: "Kenarlık & Ayırıcı", value: "1px full-bleed" },
  { label: "Izgara & Barlar", value: "54px · 12px gap" },
  { label: "Renk Dengesi", value: "90 · 9 · 1" }
];

export function OverviewPage({ ctx }: OverviewPageProps) {
  const { toast } = useToast();

  function copyToken(token: string) {
    const snippet = `var(${token})`;
    void navigator.clipboard?.writeText(snippet);
    toast({
      title: "Token kopyalandı",
      description: snippet,
      variant: "info",
      durationMs: 1800
    });
  }

  return (
    <div className="uk-page">
      {/* Editorial Header */}
      <header className="uk-head">
        <div className="uk-head-copy">
          <span className="uk-kicker">@malik/ui</span>
          <h1 className="uk-title">Tasarım Sistemi</h1>
          <p className="uk-lead">
            Tüm ekosistem uygulamalarının ortak bileşen kütüphanesi. Sıfır gölge, tam genişlikte 1px
            ayırıcılar ve katı CSS Grid disiplini.
          </p>
        </div>

        <div className="uk-head-meta">
          <span className="uk-meta-chip">Inter Variable</span>
          <span className="uk-meta-chip">{ctx.runtime.label}</span>
          <span className="uk-meta-chip">K · Tema</span>
        </div>
      </header>

      {/* Interactive Component Index */}
      <section className="uk-index-grid" aria-label="Bileşen kategorileri">
        {SECTIONS.map((sec) => (
          <button
            key={sec.route}
            type="button"
            className="uk-index-card"
            onClick={() => ctx.navigate(sec.route)}
          >
            <div className="uk-index-top">
              <span className="uk-index-num">{sec.num}</span>
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                width="14"
                height="14"
                className="uk-index-arrow"
                aria-hidden="true"
              >
                <path d="M3.5 8h9M9 4.5L12.5 8 9 11.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <h2 className="uk-index-title">{sec.title}</h2>
            <p className="uk-index-desc">{sec.desc}</p>
            <div className="uk-index-tags">
              {sec.components.map((name) => (
                <span key={name} className="uk-index-tag">
                  {name}
                </span>
              ))}
            </div>
          </button>
        ))}
      </section>

      {/* Live Foundations: Tokens + Typography & Architecture */}
      <section className="uk-foundations" aria-label="Tasarım temelleri">
        <div className="uk-box">
          <div className="uk-box-head">
            <h3 className="uk-box-title">Renk Tokenları</h3>
            <span className="uk-box-hint">Kopyalamak için tıkla</span>
          </div>
          <div className="uk-token-list">
            {COLOR_TOKENS.map((item) => (
              <button
                key={item.token}
                type="button"
                className="uk-token-row"
                onClick={() => copyToken(item.token)}
              >
                <span
                  className="uk-token-dot"
                  style={{ background: `var(${item.token})` }}
                  aria-hidden="true"
                />
                <span className="uk-token-info">
                  <span className="uk-token-name">{item.name}</span>
                  <span className="uk-token-role">{item.role}</span>
                </span>
                <code className="uk-token-code">{item.token}</code>
              </button>
            ))}
          </div>
        </div>

        <div className="uk-box">
          <div className="uk-box-head">
            <h3 className="uk-box-title">Tipografi &amp; Mimari</h3>
            <span className="uk-box-hint">Canlı ölçek</span>
          </div>
          <div className="uk-type-list">
            {TYPE_SPECIMENS.map((item) => (
              <div key={item.meta} className="uk-type-row">
                <span style={item.style}>{item.sample}</span>
                <span className="uk-type-meta">{item.meta}</span>
              </div>
            ))}
          </div>
          <div className="uk-spec-grid">
            {ARCHITECTURE_SPECS.map((spec) => (
              <div key={spec.label} className="uk-spec-cell">
                <span className="uk-spec-label">{spec.label}</span>
                <span className="uk-spec-val">{spec.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
