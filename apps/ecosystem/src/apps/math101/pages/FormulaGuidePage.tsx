import { useState } from "react";
import { AlertTriangle, RotateCcw, RotateCw } from "lucide-react";
import { Badge, Button } from "@malik/ui";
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

const FORMULA_INDEX: Array<{ id: FormulaId; num: string; title: string; group: string }> = [
  { id: "wheel", num: "01", title: "Sin–Cos Saat Çarkı", group: "Trigonometri" },
  { id: "triangles", num: "02", title: "Sihirli Üçgenler", group: "Trigonometri" },
  { id: "exp", num: "03", title: "Üstel (eˣ ve aˣ)", group: "Üstel & Log" },
  { id: "log", num: "04", title: "Logaritma & 1/x Köprüsü", group: "Üstel & Log" },
  { id: "brothers", num: "05", title: "3 Kardeş Haritası", group: "Ters Trig" },
  { id: "hyperbolic", num: "06", title: "Hiperbolik İkizler", group: "İntegral" },
  { id: "trigsub", num: "07", title: "Köklü İntegralde 3 Kutu", group: "İntegral" },
  { id: "lapte", num: "08", title: "Kısmi İntegrasyon: LAPTE", group: "İntegral" }
];

const WHEEL_STATES = [
  { label: "sin x", neg: false },
  { label: "cos x", neg: false },
  { label: "−sin x", neg: true },
  { label: "−cos x", neg: true }
] as const;

const EXP_PRESETS = [
  { id: "ex", label: "eˣ", fn: "e^x", deriv: "e^x", integ: "e^x + C" },
  { id: "e-x", label: "e⁻ˣ", fn: "e^{-x}", deriv: "-e^{-x}", integ: "-e^{-x} + C" },
  { id: "e2x", label: "e²ˣ", fn: "e^{2x}", deriv: "2e^{2x}", integ: "\\frac{1}{2}e^{2x} + C" },
  { id: "e-3x", label: "e⁻³ˣ", fn: "e^{-3x}", deriv: "-3e^{-3x}", integ: "-\\frac{1}{3}e^{-3x} + C" },
  { id: "2x", label: "2ˣ", fn: "2^x", deriv: "2^x \\ln 2", integ: "\\frac{2^x}{\\ln 2} + C" }
] as const;

export function FormulaGuidePage() {
  const [selected, setSelected] = useState<FormulaId | "all">("all");
  const [wheelIdx, setWheelIdx] = useState(0);
  const [lastWheelOp, setLastWheelOp] = useState<string>("Döndürmek için butonları kullan");
  const [expId, setExpId] = useState<(typeof EXP_PRESETS)[number]["id"]>("ex");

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

  const activeExp = EXP_PRESETS.find((e) => e.id === expId) ?? EXP_PRESETS[0];
  const show = (id: FormulaId) => selected === "all" || selected === id;

  return (
    <div className="math-layout">
      <div className="math-main-col">
        <div className="math-guide-header">
          <div>
            <div className="math-eyebrow">MATH 101 · FORMÜL REHBERİ</div>
            <h1 className="math-title">Görsel Referans Kartları</h1>
          </div>
          {selected !== "all" && (
            <Button variant="secondary" size="sm" onClick={() => setSelected("all")}>
              Tüm Kartları Göster (8)
            </Button>
          )}
        </div>

        <div className={`math-formula-grid${selected !== "all" ? " is-single" : ""}`}>
          {/* 01. SIN-COS WHEEL */}
          {show("wheel") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">01</span>
                  <h2>Sin–Cos Saat Çarkı</h2>
                </div>
                <Badge variant="neutral">↻ Türev · ↺ İntegral</Badge>
              </header>

              <div className="math-svg-box">
                <svg viewBox="0 0 290 226" width="268" height="208" aria-label="Sin-Cos Saat Çarkı">
                  <defs>
                    <marker id="mf-ag" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
                    </marker>
                    <marker id="mf-ao" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--text-muted)" />
                    </marker>
                  </defs>
                  <path d="M 176 30 A 84 84 0 0 1 224 80" fill="none" stroke="var(--accent)" strokeWidth="2.2" markerEnd="url(#mf-ag)" />
                  <path d="M 224 144 A 84 84 0 0 1 176 194" fill="none" stroke="var(--accent)" strokeWidth="2.2" markerEnd="url(#mf-ag)" />
                  <path d="M 114 194 A 84 84 0 0 1 66 144" fill="none" stroke="var(--accent)" strokeWidth="2.2" markerEnd="url(#mf-ag)" />
                  <path d="M 66 80 A 84 84 0 0 1 114 30" fill="none" stroke="var(--accent)" strokeWidth="2.2" markerEnd="url(#mf-ag)" />

                  <path d="M 196 90 A 54 54 0 0 0 166 62" fill="none" stroke="var(--text-muted)" strokeWidth="1.6" strokeDasharray="4,3" markerEnd="url(#mf-ao)" />
                  <path d="M 166 162 A 54 54 0 0 0 196 134" fill="none" stroke="var(--text-muted)" strokeWidth="1.6" strokeDasharray="4,3" markerEnd="url(#mf-ao)" />
                  <path d="M 94 134 A 54 54 0 0 0 124 162" fill="none" stroke="var(--text-muted)" strokeWidth="1.6" strokeDasharray="4,3" markerEnd="url(#mf-ao)" />
                  <path d="M 124 62 A 54 54 0 0 0 94 90" fill="none" stroke="var(--text-muted)" strokeWidth="1.6" strokeDasharray="4,3" markerEnd="url(#mf-ao)" />

                  <circle cx="145" cy="112" r="36" fill="var(--canvas)" stroke="var(--border)" strokeWidth="1.2" />
                  <text x="145" y="105" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--accent)">↻ TÜREV</text>
                  <text x="145" y="116" textAnchor="middle" fontSize="7.2" fill="var(--text-muted)">Saat yönü</text>
                  <text x="145" y="129" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--text-secondary)">↺ İNTEGRAL</text>

                  {[
                    { x: 112, y: 12, w: 66, label: "sin x" },
                    { x: 210, y: 97, w: 68, label: "cos x" },
                    { x: 110, y: 182, w: 70, label: "−sin x" },
                    { x: 10, y: 97, w: 70, label: "−cos x" }
                  ].map((node, idx) => {
                    const active = wheelIdx === idx;
                    return (
                      <g key={node.label}>
                        <rect
                          x={node.x}
                          y={node.y}
                          width={node.w}
                          height={30}
                          rx={7}
                          fill={active ? "var(--accent)" : "var(--surface-elevated)"}
                          stroke={active ? "var(--accent)" : idx >= 2 ? "var(--danger)" : "var(--border-strong)"}
                          strokeWidth={active ? 2 : 1.4}
                        />
                        <text
                          x={node.x + node.w / 2}
                          y={node.y + 20}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          fill={active ? "#141413" : idx >= 2 ? "var(--danger)" : "var(--text)"}
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="math-f-controls">
                <Button variant="primary" size="sm" onClick={() => spinWheel(1)}>
                  <RotateCw size={13} />
                  Türev Al
                </Button>
                <Button variant="secondary" size="sm" onClick={() => spinWheel(-1)}>
                  <RotateCcw size={13} />
                  İntegral Al
                </Button>
                <span className="math-f-live">{lastWheelOp}</span>
              </div>

              <div className="math-f-callout">
                <p>
                  <strong>Katsayı Hilesi:</strong> <MathInline tex="\sin(kx)" /> ve{" "}
                  <MathInline tex="\cos(kx)" /> için türevde <MathInline tex="k" /> ile <b>çarp</b>,
                  integralde <MathInline tex="k" />&apos;ya <b>böl</b>.
                </p>
                <p className="math-f-example">
                  Örnek: <MathInline tex="\int \cos(4x)\,dx = \frac{1}{4}\sin(4x) + C" />
                </p>
              </div>
            </section>
          )}

          {/* 02. MAGIC TRIANGLES */}
          {show("triangles") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">02</span>
                  <h2>Sihirli Üçgenler (Tan, Sec, Cot, Csc)</h2>
                </div>
                <Badge variant="neutral">1 köşeyi kapat</Badge>
              </header>

              <div className="math-svg-box">
                <svg viewBox="0 0 300 156" width="290" height="150" aria-label="Sihirli Üçgenler">
                  <polygon points="75,24 22,122 128,122" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
                  <text x="75" y="92" textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--accent)">+</text>
                  <text x="75" y="106" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="var(--accent)">ARTI ÜÇGENİ</text>
                  <rect x="47" y="6" width="56" height="24" rx="5" fill="var(--surface-elevated)" stroke="var(--accent)" strokeWidth="1.4" />
                  <text x="75" y="22" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text)">tan x</text>
                  <rect x="2" y="110" width="52" height="24" rx="5" fill="var(--surface-elevated)" stroke="var(--accent)" strokeWidth="1.4" />
                  <text x="28" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text)">sec x</text>
                  <rect x="96" y="110" width="52" height="24" rx="5" fill="var(--surface-elevated)" stroke="var(--accent)" strokeWidth="1.4" />
                  <text x="122" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text)">sec x</text>
                  <text x="75" y="148" textAnchor="middle" fontSize="7.8" fill="var(--text-muted)">(tan x)&apos; = sec²x · (sec x)&apos; = sec x tan x</text>

                  <polygon points="225,24 172,122 278,122" fill="var(--danger-soft)" stroke="var(--danger)" strokeWidth="1.8" strokeLinejoin="round" />
                  <text x="225" y="92" textAnchor="middle" fontSize="20" fontWeight="800" fill="var(--danger)">−</text>
                  <text x="225" y="106" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="var(--danger)">&ldquo;CO-&rdquo; EKSİ ÜÇGENİ</text>
                  <rect x="197" y="6" width="56" height="24" rx="5" fill="var(--surface-elevated)" stroke="var(--danger)" strokeWidth="1.4" />
                  <text x="225" y="22" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text)">cot x</text>
                  <rect x="152" y="110" width="52" height="24" rx="5" fill="var(--surface-elevated)" stroke="var(--danger)" strokeWidth="1.4" />
                  <text x="178" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text)">csc x</text>
                  <rect x="246" y="110" width="52" height="24" rx="5" fill="var(--surface-elevated)" stroke="var(--danger)" strokeWidth="1.4" />
                  <text x="272" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text)">csc x</text>
                  <text x="225" y="148" textAnchor="middle" fontSize="7.8" fill="var(--danger)">(cot x)&apos; = −csc²x · (csc x)&apos; = −csc x cot x</text>
                </svg>
              </div>

              <div className="math-f-callout is-warn">
                <AlertTriangle size={14} />
                <p>
                  <strong>&ldquo;C&rdquo; Kuralı:</strong> Adı <b>C</b> ile başlayan (<code>cos, cot, csc, arccos</code>) tüm türevler <b>eksi (−)</b> alır.
                </p>
              </div>

              <div className="math-f-callout">
                <p>
                  <MathInline tex="\int \tan x\,dx = -\ln|\cos x| + C" /> &nbsp;·&nbsp;{" "}
                  <MathInline tex="\int \cot x\,dx = \ln|\sin x| + C" />
                </p>
              </div>
            </section>
          )}

          {/* 03. EXPONENTIAL */}
          {show("exp") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">03</span>
                  <h2>Üstel Fonksiyonlar</h2>
                </div>
                <Badge variant="neutral">Türevde çarp · İntegralde böl</Badge>
              </header>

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

              <div className="math-f-live-box">
                <span><strong>Fonksiyon:</strong> <MathInline tex={activeExp.fn} /></span>
                <span><strong>Türev:</strong> <MathInline tex={activeExp.deriv} /></span>
                <span><strong>İntegral:</strong> <MathInline tex={activeExp.integ} /></span>
              </div>
            </section>
          )}

          {/* 04. LOGARITHM */}
          {show("log") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">04</span>
                  <h2>Logaritma ve 1/x Köprüsü</h2>
                </div>
                <Badge variant="warning">Sınav Tuzağı</Badge>
              </header>

              <div className="math-svg-box">
                <svg viewBox="0 0 280 70" width="268" height="66" aria-label="ln x ve 1/x köprüsü">
                  <defs>
                    <marker id="mf-ag2" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
                    </marker>
                    <marker id="mf-ao2" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--text-muted)" />
                    </marker>
                  </defs>
                  <rect x="14" y="16" width="72" height="36" rx="7" fill="var(--canvas)" stroke="var(--border-strong)" strokeWidth="1.4" />
                  <text x="50" y="39" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">ln |x|</text>
                  <rect x="194" y="16" width="72" height="36" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.4" />
                  <text x="230" y="39" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--accent)">1 / x</text>
                  <path d="M 88 23 Q 140 5 189 23" fill="none" stroke="var(--accent)" strokeWidth="2" markerEnd="url(#mf-ag2)" />
                  <text x="140" y="12" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="var(--accent)">TÜREV</text>
                  <path d="M 192 46 Q 140 64 91 46" fill="none" stroke="var(--text-muted)" strokeWidth="2" markerEnd="url(#mf-ao2)" />
                  <text x="140" y="65" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="var(--text-muted)">İNTEGRAL</text>
                </svg>
              </div>

              <div className="math-f-callout is-warn">
                <AlertTriangle size={14} />
                <p>
                  <strong>Tuzak:</strong> <MathInline tex="\int \ln x\,dx \neq \frac{1}{x}" /> — Doğrusu:{" "}
                  <MathInline tex="\int \ln x\,dx = x\ln x - x + C" /> (<em>&ldquo;x&apos;i yanına al, x&apos;i çıkar&rdquo;</em>)
                </p>
              </div>

              <div className="math-f-callout">
                <p>• <MathInline tex="(\ln|u|)' = \dfrac{u'}{u}" /> (içinin türevi üste, kendisi alta)</p>
                <p>• <MathInline tex="\int \frac{f'(x)}{f(x)}\,dx = \ln|f(x)| + C" /></p>
              </div>
            </section>
          )}

          {/* 05. 3 BROTHERS */}
          {show("brothers") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">05</span>
                  <h2>&ldquo;3 Kardeş&rdquo; Haritası</h2>
                </div>
                <Badge variant="neutral">Kök ve işaret farkı</Badge>
              </header>

              <div className="math-bro-stack">
                <div className="math-bro-item">
                  <div className="math-bro-head">
                    <span>1. Kök YOK · ARTI (+)</span>
                    <Badge variant="success">arctan</Badge>
                  </div>
                  <MathInline tex="\int \frac{1}{a^2 + x^2}\,dx = \frac{1}{a}\arctan\!\left(\frac{x}{a}\right) + C" display />
                  <p className="math-bro-sub">Türev: <MathInline tex="(\arctan x)' = \frac{1}{1+x^2}" /> · <em>t harfi + işaretine benzer</em></p>
                </div>

                <div className="math-bro-item">
                  <div className="math-bro-head">
                    <span>2. Kök VAR · EKSİ (−)</span>
                    <Badge variant="success">arcsin</Badge>
                  </div>
                  <MathInline tex="\int \frac{1}{\sqrt{a^2 - x^2}}\,dx = \arcsin\!\left(\frac{x}{a}\right) + C" display />
                  <p className="math-bro-sub">Türev: <MathInline tex="(\arcsin x)' = \frac{1}{\sqrt{1-x^2}}" /> · <em>Başında <MathInline tex="\frac{1}{a}" /> YOK!</em></p>
                </div>

                <div className="math-bro-item is-trap">
                  <div className="math-bro-head">
                    <span>3. Kök YOK · EKSİ (−)</span>
                    <Badge variant="warning">TUZAK!</Badge>
                  </div>
                  <MathInline tex="\int \frac{1}{1 - x^2}\,dx = \frac{1}{2}\ln\left|\frac{1+x}{1-x}\right| + C" display />
                  <p className="math-bro-sub">Bu <MathInline tex="\arctan" /> değildir! <MathInline tex="(1-x)(1+x)" /> şeklinde basit kesirlere ayır.</p>
                </div>
              </div>
            </section>
          )}

          {/* 06. HYPERBOLIC */}
          {show("hyperbolic") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">06</span>
                  <h2>Hiperbolik İkizler</h2>
                </div>
                <Badge variant="neutral">Eksi yok</Badge>
              </header>
              <div className="math-f-callout">
                <p>• <MathInline tex="(\sinh x)' = \cosh x" /> &nbsp;·&nbsp; <MathInline tex="(\cosh x)' = \sinh x" /> (İntegralde de aynen)</p>
                <p>• <MathInline tex="\cosh x + \sinh x = e^x" /> &nbsp;·&nbsp; <MathInline tex="\cosh x - \sinh x = e^{-x}" /></p>
                <p>• <MathInline tex="\cosh^2 x - \sinh^2 x = 1" /></p>
              </div>
            </section>
          )}

          {/* 07. TRIG SUB */}
          {show("trigsub") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">07</span>
                  <h2>Köklü İntegralde 3 Kutu (6.3)</h2>
                </div>
                <Badge variant="neutral">Trig yerine koyma</Badge>
              </header>
              <table className="math-mini-tbl">
                <thead>
                  <tr>
                    <th>Gördüğün</th>
                    <th>Dönüşüm</th>
                    <th>Kök Sonucu</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td><MathInline tex="\sqrt{a^2 - x^2}" /></td><td><b><MathInline tex="x = a\sin\theta" /></b></td><td><MathInline tex="a\cos\theta" /></td></tr>
                  <tr><td><MathInline tex="\sqrt{a^2 + x^2}" /></td><td><b><MathInline tex="x = a\tan\theta" /></b></td><td><MathInline tex="a\sec\theta" /></td></tr>
                  <tr><td><MathInline tex="\sqrt{x^2 - a^2}" /></td><td><b><MathInline tex="x = a\sec\theta" /></b></td><td><MathInline tex="a\tan\theta" /></td></tr>
                </tbody>
              </table>
            </section>
          )}

          {/* 08. LAPTE */}
          {show("lapte") && (
            <section className="math-f-card">
              <header className="math-f-head">
                <div className="math-f-title-row">
                  <span className="math-f-num">08</span>
                  <h2>Kısmi İntegrasyon: LAPTE</h2>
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
              <div className="math-f-callout">
                <p>
                  <MathInline tex="\int u\,dv = uv - \int v\,du" /> · Örnek: <MathInline tex="\int x\ln x\,dx \Rightarrow u = \ln x" />
                </p>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Right Rail: Formula Index (Farsca LessonsPage DNA) */}
      <aside className="math-right-rail" aria-label="Formül dizini">
        <div className="math-rail-head">
          <span>FORMÜL DİZİNİ</span>
          <span className="math-rail-pct">8 KART</span>
        </div>
        <div className="math-rail-list">
          <button
            type="button"
            className={`math-rail-item${selected === "all" ? " is-active" : ""}`}
            onClick={() => setSelected("all")}
          >
            <span className="math-rail-dot" aria-hidden="true" />
            <span className="math-rail-label"><b>Tümü</b> · 8 Formül Kartı</span>
          </button>
          {FORMULA_INDEX.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`math-rail-item${selected === item.id ? " is-active" : ""}`}
              onClick={() => setSelected(item.id)}
            >
              <span className="math-rail-dot" aria-hidden="true" />
              <span className="math-rail-label">
                <b>{item.num}</b> · {item.title}
              </span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
