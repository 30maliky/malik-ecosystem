import { useRef, useState } from "react";
import { RotateCcw, RotateCw } from "lucide-react";
import { Badge, Button, Card } from "@malik/ui";
import { MathInline } from "../MathText";
import "../math101.css";

type FormulaId =
  | "wheel"
  | "triangles"
  | "exp"
  | "log"
  | "brothers"
  | "hyperbolic"
  | "trigsub"
  | "lapte";

const FORMULA_INDEX: Array<{ id: FormulaId; title: string; subtitle: string }> = [
  { id: "wheel", title: "Sin–Cos Saat Çarkı", subtitle: "Türev & İntegral yönü" },
  { id: "triangles", title: "Sihirli Üçgenler", subtitle: "Tan, Sec, Cot, Csc" },
  { id: "exp", title: "Üstel Fonksiyonlar", subtitle: "eˣ ve aˣ" },
  { id: "log", title: "Logaritma & 1/x Köprüsü", subtitle: "ln|x| sınav tuzağı" },
  { id: "brothers", title: "3 Kardeş Haritası", subtitle: "arctan · arcsin · kesir" },
  { id: "hyperbolic", title: "Hiperbolik İkizler", subtitle: "sinh & cosh" },
  { id: "trigsub", title: "Köklü İntegralde 3 Kutu", subtitle: "Trig yerine koyma" },
  { id: "lapte", title: "Kısmi İntegrasyon: LAPTE", subtitle: "u seçme sırası" }
];

const WHEEL_STATES = [
  { label: "sin x" },
  { label: "cos x" },
  { label: "−sin x" },
  { label: "−cos x" }
] as const;

const EXP_PRESETS = [
  { id: "ex", label: "eˣ", fn: "e^x", deriv: "e^x", integ: "e^x + C" },
  { id: "e-x", label: "e⁻ˣ", fn: "e^{-x}", deriv: "-e^{-x}", integ: "-e^{-x} + C" },
  { id: "e2x", label: "e²ˣ", fn: "e^{2x}", deriv: "2e^{2x}", integ: "\\frac{1}{2}e^{2x} + C" },
  { id: "e-3x", label: "e⁻³ˣ", fn: "e^{-3x}", deriv: "-3e^{-3x}", integ: "-\\frac{1}{3}e^{-3x} + C" },
  { id: "2x", label: "2ˣ", fn: "2^x", deriv: "2^x \\ln 2", integ: "\\frac{2^x}{\\ln 2} + C" }
] as const;

export function FormulaGuidePage() {
  const [activeId, setActiveId] = useState<FormulaId>("wheel");
  const [wheelIdx, setWheelIdx] = useState(0);
  const [lastWheelOp, setLastWheelOp] = useState<string>("Döndürmek için butonları kullan");
  const [expId, setExpId] = useState<(typeof EXP_PRESETS)[number]["id"]>("ex");
  const cardRefs = useRef<Partial<Record<FormulaId, HTMLElement | null>>>({});

  const spinWheel = (dir: 1 | -1) => {
    const prev = WHEEL_STATES[wheelIdx]!;
    const nextIdx = (wheelIdx + dir + 4) % 4;
    const next = WHEEL_STATES[nextIdx]!;
    setWheelIdx(nextIdx);
    setLastWheelOp(
      dir === 1
        ? `(${prev.label})' = ${next.label}`
        : `∫ ${prev.label} dx = ${next.label} + C`
    );
  };

  const jumpToCard = (id: FormulaId) => {
    setActiveId(id);
    const el = cardRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const activeExp = EXP_PRESETS.find((e) => e.id === expId) ?? EXP_PRESETS[0];

  const outlineItems = FORMULA_INDEX.map((item) => ({
    id: item.id,
    label: item.title,
    description: item.subtitle,
    status: item.id === activeId ? ("active" as const) : ("default" as const),
    onClick: () => jumpToCard(item.id)
  }));

  return (
    <div className="math-page">
      <Card
        variant="outline"
        title="Formül Rehberi"
        badge="8 kart"
        items={outlineItems}
        compact
      >
        <div className="math-flow">
          <Card
            variant="header"
            kicker="MATH 101 · FORMÜL REHBERİ"
            title="Görsel Referans Kartları"
            description="Sınavda en çok kullanılan türev, integral ve dönüşüm kalıpları."
          />

          <div className="math-formula-stack">
            {/* 01. SIN-COS WHEEL */}
            <article
              ref={(el) => { cardRefs.current.wheel = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">01</span>
                  <h2 className="math-ed-title">Sin–Cos Saat Çarkı</h2>
                </div>
                <Badge variant="neutral">Saat yönü türev · Ters yön integral</Badge>
              </header>

              <div className="math-diagram-well">
                <svg viewBox="0 0 300 226" width="280" height="210" aria-label="Sin-Cos Saat Çarkı">
                  <defs>
                    <marker id="mf-cw" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
                    </marker>
                    <marker id="mf-ccw" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--text-muted)" />
                    </marker>
                  </defs>
                  <path d="M 182 30 A 84 84 0 0 1 230 80" fill="none" stroke="var(--accent)" strokeWidth="1.8" markerEnd="url(#mf-cw)" />
                  <path d="M 230 144 A 84 84 0 0 1 182 194" fill="none" stroke="var(--accent)" strokeWidth="1.8" markerEnd="url(#mf-cw)" />
                  <path d="M 118 194 A 84 84 0 0 1 70 144" fill="none" stroke="var(--accent)" strokeWidth="1.8" markerEnd="url(#mf-cw)" />
                  <path d="M 70 80 A 84 84 0 0 1 118 30" fill="none" stroke="var(--accent)" strokeWidth="1.8" markerEnd="url(#mf-cw)" />

                  <path d="M 200 90 A 54 54 0 0 0 170 62" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="4,3" markerEnd="url(#mf-ccw)" />
                  <path d="M 170 162 A 54 54 0 0 0 200 134" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="4,3" markerEnd="url(#mf-ccw)" />
                  <path d="M 100 134 A 54 54 0 0 0 130 162" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="4,3" markerEnd="url(#mf-ccw)" />
                  <path d="M 130 62 A 54 54 0 0 0 100 90" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="4,3" markerEnd="url(#mf-ccw)" />

                  <circle cx="150" cy="112" r="37" fill="var(--surface)" stroke="var(--border)" strokeWidth="1" />
                  <text x="150" y="106" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--text)">↻ TÜREV</text>
                  <text x="150" y="124" textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--text-muted)">↺ İNTEGRAL</text>

                  {[
                    { x: 115, y: 12, w: 70, label: "sin x" },
                    { x: 214, y: 97, w: 72, label: "cos x" },
                    { x: 113, y: 182, w: 74, label: "−sin x" },
                    { x: 14, y: 97, w: 74, label: "−cos x" }
                  ].map((node, idx) => {
                    const active = wheelIdx === idx;
                    return (
                      <g key={node.label}>
                        <rect
                          x={node.x}
                          y={node.y}
                          width={node.w}
                          height={30}
                          rx={8}
                          fill={active ? "var(--accent-soft)" : "var(--surface)"}
                          stroke={active ? "var(--accent)" : "var(--border-strong)"}
                          strokeWidth={active ? 1.6 : 1.1}
                        />
                        <text
                          x={node.x + node.w / 2}
                          y={node.y + 19.5}
                          textAnchor="middle"
                          fontSize="12.5"
                          fontWeight="650"
                          fill={active ? "var(--accent-text)" : "var(--text)"}
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="math-f-controls">
                  <Button variant="secondary" size="sm" leftIcon={<RotateCw size={13} />} onClick={() => spinWheel(1)}>
                    Türev Al
                  </Button>
                  <Button variant="secondary" size="sm" leftIcon={<RotateCcw size={13} />} onClick={() => spinWheel(-1)}>
                    İntegral Al
                  </Button>
                  <span className="math-f-live">{lastWheelOp}</span>
                </div>
              </div>

              <div className="math-ed-callout">
                <span className="math-ed-callout-tag">İPUCU</span>
                <div className="math-ed-callout-body">
                  <MathInline tex="\sin(kx)" /> ve <MathInline tex="\cos(kx)" /> için türevde{" "}
                  <MathInline tex="k" /> ile <strong>çarp</strong>, integralde <MathInline tex="k" />&apos;ya{" "}
                  <strong>böl</strong>. Örnek:{" "}
                  <MathInline tex="\int \cos(4x)\,dx = \frac{1}{4}\sin(4x) + C" />
                </div>
              </div>
            </article>

            {/* 02. MAGIC TRIANGLES */}
            <article
              ref={(el) => { cardRefs.current.triangles = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">02</span>
                  <h2 className="math-ed-title">Sihirli Üçgenler (Tan, Sec, Cot, Csc)</h2>
                </div>
                <Badge variant="neutral">Bir köşeyi kapat, diğer ikisini çarp</Badge>
              </header>

              <div className="math-diagram-well">
                <svg viewBox="0 0 460 152" width="440" height="146" aria-label="Sihirli Üçgenler">
                  {/* Left: Plus Triangle (Calm Accent) */}
                  <polygon points="105,28 40,124 170,124" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.4" strokeLinejoin="round" />
                  <text x="105" y="92" textAnchor="middle" fontSize="18" fontWeight="700" fill="var(--accent-text)">+</text>
                  <text x="105" y="108" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--text-muted)" letterSpacing="0.06em">ARTI</text>
                  <rect x="71" y="6" width="68" height="28" rx="7" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.1" />
                  <text x="105" y="24" textAnchor="middle" fontSize="12.5" fontWeight="650" fill="var(--text)">tan x</text>
                  <rect x="8" y="110" width="64" height="28" rx="7" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.1" />
                  <text x="40" y="128" textAnchor="middle" fontSize="12.5" fontWeight="650" fill="var(--text)">sec x</text>
                  <rect x="138" y="110" width="64" height="28" rx="7" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.1" />
                  <text x="170" y="128" textAnchor="middle" fontSize="12.5" fontWeight="650" fill="var(--text)">sec x</text>

                  {/* Right: Minus Triangle (Calm Neutral Stone — Zero Harsh Red) */}
                  <polygon points="355,28 290,124 420,124" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.4" strokeLinejoin="round" />
                  <text x="355" y="92" textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--text-secondary)">−</text>
                  <text x="355" y="108" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--text-muted)" letterSpacing="0.06em">CO- EKSİ</text>
                  <rect x="321" y="6" width="68" height="28" rx="7" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.1" />
                  <text x="355" y="24" textAnchor="middle" fontSize="12.5" fontWeight="650" fill="var(--text)">cot x</text>
                  <rect x="258" y="110" width="64" height="28" rx="7" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.1" />
                  <text x="290" y="128" textAnchor="middle" fontSize="12.5" fontWeight="650" fill="var(--text)">csc x</text>
                  <rect x="388" y="110" width="64" height="28" rx="7" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.1" />
                  <text x="420" y="128" textAnchor="middle" fontSize="12.5" fontWeight="650" fill="var(--text)">csc x</text>
                </svg>
              </div>

              <div className="math-two-col">
                <div className="math-ed-subcard">
                  <span className="math-ed-sublabel">Artı (+) Türevleri</span>
                  <div className="math-ed-formula-line">
                    <MathInline tex="(\tan x)' = \sec^2 x" />
                    <span className="math-dot-sep">·</span>
                    <MathInline tex="(\sec x)' = \sec x \tan x" />
                  </div>
                </div>
                <div className="math-ed-subcard">
                  <span className="math-ed-sublabel">Co- Eksi (−) Türevleri</span>
                  <div className="math-ed-formula-line">
                    <MathInline tex="(\cot x)' = -\csc^2 x" />
                    <span className="math-dot-sep">·</span>
                    <MathInline tex="(\csc x)' = -\csc x \cot x" />
                  </div>
                </div>
              </div>

              <div className="math-ed-callout">
                <span className="math-ed-callout-tag">KURAL</span>
                <div className="math-ed-callout-body">
                  Adı <strong>C</strong> ile başlayan (<span className="math-inline-code">cos, cot, csc, arccos</span>) tüm türevler <strong>eksi (−)</strong> alır. Ayrıca:{" "}
                  <MathInline tex="\int \tan x\,dx = -\ln|\cos x| + C" /> ve{" "}
                  <MathInline tex="\int \cot x\,dx = \ln|\sin x| + C" />.
                </div>
              </div>
            </article>

            {/* 03. EXPONENTIAL */}
            <article
              ref={(el) => { cardRefs.current.exp = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">03</span>
                  <h2 className="math-ed-title">Üstel Fonksiyonlar</h2>
                </div>
                <Badge variant="neutral">Türevde çarp · İntegralde böl</Badge>
              </header>

              <div className="math-ed-table-wrap">
                <table className="math-mini-tbl">
                  <thead>
                    <tr>
                      <th>Fonksiyon</th>
                      <th>Türev (Çarp)</th>
                      <th>İntegral (Böl)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td><MathInline tex="e^x" /></td><td><MathInline tex="e^x" /></td><td><MathInline tex="e^x + C" /></td></tr>
                    <tr><td><MathInline tex="e^{-x}" /></td><td><MathInline tex="-e^{-x}" /></td><td><MathInline tex="-e^{-x} + C" /></td></tr>
                    <tr><td><MathInline tex="e^{2x}" /></td><td><MathInline tex="2e^{2x}" /></td><td><MathInline tex="\frac{1}{2}e^{2x} + C" /></td></tr>
                    <tr><td><MathInline tex="a^x" /></td><td><MathInline tex="a^x \ln a" /></td><td><MathInline tex="\frac{a^x}{\ln a} + C" /></td></tr>
                  </tbody>
                </table>
              </div>

              <div className="math-f-controls">
                {EXP_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`math-pill${expId === p.id ? " is-active" : ""}`}
                    onClick={() => setExpId(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="math-ed-live-strip">
                <span><strong>Fonksiyon:</strong> <MathInline tex={activeExp.fn} /></span>
                <span><strong>Türev:</strong> <MathInline tex={activeExp.deriv} /></span>
                <span><strong>İntegral:</strong> <MathInline tex={activeExp.integ} /></span>
              </div>
            </article>

            {/* 04. LOGARITHM */}
            <article
              ref={(el) => { cardRefs.current.log = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">04</span>
                  <h2 className="math-ed-title">Logaritma ve 1/x Köprüsü</h2>
                </div>
                <Badge variant="neutral">Zincir kuralı &amp; ln integrali</Badge>
              </header>

              <div className="math-two-col">
                <div className="math-ed-subcard">
                  <span className="math-ed-sublabel">Türev Köprüsü</span>
                  <div className="math-ed-formula-line">
                    <MathInline tex="(\ln|x|)' = \frac{1}{x}" />
                    <span className="math-dot-sep">·</span>
                    <MathInline tex="(\ln|u|)' = \frac{u'}{u}" />
                  </div>
                </div>
                <div className="math-ed-subcard">
                  <span className="math-ed-sublabel">İntegral Köprüsü</span>
                  <div className="math-ed-formula-line">
                    <MathInline tex="\int \frac{1}{x}\,dx = \ln|x| + C" />
                    <span className="math-dot-sep">·</span>
                    <MathInline tex="\int \frac{f'(x)}{f(x)}\,dx = \ln|f(x)| + C" />
                  </div>
                </div>
              </div>

              <div className="math-ed-callout">
                <span className="math-ed-callout-tag">DİKKAT</span>
                <div className="math-ed-callout-body">
                  <MathInline tex="\int \ln x\,dx \neq \frac{1}{x}" /> — Doğrusu kısmi integrasyonla{" "}
                  <MathInline tex="\int \ln x\,dx = x\ln x - x + C" /> (<em>&ldquo;x&apos;i yanına al, x&apos;i çıkar&rdquo;</em>).
                </div>
              </div>
            </article>

            {/* 05. 3 BROTHERS */}
            <article
              ref={(el) => { cardRefs.current.brothers = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">05</span>
                  <h2 className="math-ed-title">&ldquo;3 Kardeş&rdquo; Haritası</h2>
                </div>
                <Badge variant="neutral">Kök ve işaret farkı</Badge>
              </header>

              <div className="math-ed-list">
                <div className="math-ed-list-row">
                  <div className="math-ed-row-top">
                    <span className="math-ed-sublabel">1. Kök Yok · Artı (+) → arctan</span>
                  </div>
                  <MathInline tex="\int \frac{1}{a^2 + x^2}\,dx = \frac{1}{a}\arctan\!\left(\frac{x}{a}\right) + C" display />
                  <p className="math-ed-muted">Türev: <MathInline tex="(\arctan x)' = \frac{1}{1+x^2}" /></p>
                </div>

                <div className="math-ed-list-row">
                  <div className="math-ed-row-top">
                    <span className="math-ed-sublabel">2. Kök Var · Eksi (−) → arcsin</span>
                  </div>
                  <MathInline tex="\int \frac{1}{\sqrt{a^2 - x^2}}\,dx = \arcsin\!\left(\frac{x}{a}\right) + C" display />
                  <p className="math-ed-muted">Türev: <MathInline tex="(\arcsin x)' = \frac{1}{\sqrt{1-x^2}}" /> (başında <MathInline tex="1/a" /> katsayısı yoktur)</p>
                </div>

                <div className="math-ed-list-row">
                  <div className="math-ed-row-top">
                    <span className="math-ed-sublabel is-accent">3. Kök Yok · Eksi (−) → Basit Kesir (arctan değildir)</span>
                  </div>
                  <MathInline tex="\int \frac{1}{1 - x^2}\,dx = \frac{1}{2}\ln\left|\frac{1+x}{1-x}\right| + C" display />
                  <p className="math-ed-muted">Paydayı <MathInline tex="(1-x)(1+x)" /> çarpanlarına ayırarak çöz.</p>
                </div>
              </div>
            </article>

            {/* 06. HYPERBOLIC */}
            <article
              ref={(el) => { cardRefs.current.hyperbolic = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">06</span>
                  <h2 className="math-ed-title">Hiperbolik İkizler</h2>
                </div>
                <Badge variant="neutral">Türev ve integralde eksi işareti yok</Badge>
              </header>

              <div className="math-two-col">
                <div className="math-ed-subcard">
                  <span className="math-ed-sublabel">Türev &amp; İntegral</span>
                  <div className="math-ed-formula-line">
                    <MathInline tex="(\sinh x)' = \cosh x" />
                    <span className="math-dot-sep">·</span>
                    <MathInline tex="(\cosh x)' = \sinh x" />
                  </div>
                </div>
                <div className="math-ed-subcard">
                  <span className="math-ed-sublabel">Özdeşlikler</span>
                  <div className="math-ed-formula-line">
                    <MathInline tex="\cosh^2 x - \sinh^2 x = 1" />
                    <span className="math-dot-sep">·</span>
                    <MathInline tex="\cosh x \pm \sinh x = e^{\pm x}" />
                  </div>
                </div>
              </div>
            </article>

            {/* 07. TRIG SUB */}
            <article
              ref={(el) => { cardRefs.current.trigsub = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">07</span>
                  <h2 className="math-ed-title">Köklü İntegralde 3 Kutu</h2>
                </div>
                <Badge variant="neutral">Trigonometrik yerine koyma</Badge>
              </header>

              <div className="math-ed-table-wrap">
                <table className="math-mini-tbl">
                  <thead>
                    <tr>
                      <th>Kök İfadesi</th>
                      <th>Dönüşüm</th>
                      <th>Kökten Çıkan</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td><MathInline tex="\sqrt{a^2 - x^2}" /></td><td><MathInline tex="x = a\sin\theta" /></td><td><MathInline tex="a\cos\theta" /></td></tr>
                    <tr><td><MathInline tex="\sqrt{a^2 + x^2}" /></td><td><MathInline tex="x = a\tan\theta" /></td><td><MathInline tex="a\sec\theta" /></td></tr>
                    <tr><td><MathInline tex="\sqrt{x^2 - a^2}" /></td><td><MathInline tex="x = a\sec\theta" /></td><td><MathInline tex="a\tan\theta" /></td></tr>
                  </tbody>
                </table>
              </div>
            </article>

            {/* 08. LAPTE */}
            <article
              ref={(el) => { cardRefs.current.lapte = el; }}
              className="math-ed-card"
            >
              <header className="math-ed-head">
                <div className="math-ed-title-wrap">
                  <span className="math-ed-num-pill">08</span>
                  <h2 className="math-ed-title">Kısmi İntegrasyon: LAPTE</h2>
                </div>
                <Badge variant="neutral">Soldaki u seçilir</Badge>
              </header>

              <div className="math-lapte-grid">
                {[
                  { letter: "L", tex: "\\ln x", name: "Logaritma" },
                  { letter: "A", tex: "\\arcsin", name: "Ters Trig" },
                  { letter: "P", tex: "x^n", name: "Polinom" },
                  { letter: "T", tex: "\\sin,\\cos", name: "Trig" },
                  { letter: "E", tex: "e^x, a^x", name: "Üstel" }
                ].map((cell) => (
                  <div key={cell.letter} className="math-lapte-cell">
                    <strong>{cell.letter}</strong>
                    <MathInline tex={cell.tex} />
                    <small>{cell.name}</small>
                  </div>
                ))}
              </div>

              <div className="math-ed-callout">
                <span className="math-ed-callout-tag">FORMÜL</span>
                <div className="math-ed-callout-body">
                  <MathInline tex="\int u\,dv = uv - \int v\,du" /> &nbsp;·&nbsp; Örnek:{" "}
                  <MathInline tex="\int x\ln x\,dx" /> integralinde <MathInline tex="\ln x" /> solda olduğu için{" "}
                  <MathInline tex="u = \ln x" /> seçilir.
                </div>
              </div>
            </article>
          </div>
        </div>
      </Card>
    </div>
  );
}
