import { useState } from "react";
import { AlertTriangle, RotateCcw, RotateCw } from "lucide-react";
import { Badge, Button } from "@malik/ui";
import { MathInline } from "../MathText";
import "../math101.css";

type FormulaGroup = "all" | "trig" | "expln" | "brothers" | "other";

const WHEEL_STATES = [
  { label: "sin x", tex: "\\sin x", neg: false },
  { label: "cos x", tex: "\\cos x", neg: false },
  { label: "−sin x", tex: "-\\sin x", neg: true },
  { label: "−cos x", tex: "-\\cos x", neg: true }
] as const;

const EXP_PRESETS = [
  { id: "ex", label: "eˣ", fn: "e^x", deriv: "e^x", integ: "e^x + C" },
  { id: "e-x", label: "e⁻ˣ", fn: "e^{-x}", deriv: "-e^{-x}", integ: "-e^{-x} + C" },
  { id: "e2x", label: "e²ˣ", fn: "e^{2x}", deriv: "2e^{2x}", integ: "\\frac{1}{2}e^{2x} + C" },
  { id: "e-3x", label: "e⁻³ˣ", fn: "e^{-3x}", deriv: "-3e^{-3x}", integ: "-\\frac{1}{3}e^{-3x} + C" },
  { id: "2x", label: "2ˣ", fn: "2^x", deriv: "2^x \\ln 2", integ: "\\frac{2^x}{\\ln 2} + C" }
] as const;

export function FormulaGuidePage() {
  const [group, setGroup] = useState<FormulaGroup>("all");
  const [wheelIdx, setWheelIdx] = useState(0);
  const [lastWheelOp, setLastWheelOp] = useState<string>("Döndürmek için tıkla");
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
  const show = (g: Exclude<FormulaGroup, "all">) => group === "all" || group === g;

  return (
    <div className="math-page">
      <section className="math-hero-strip">
        <div className="math-hero-top">
          <div>
            <div className="math-hero-eyebrow">MATH 101 · GÖRSEL FORMÜL REHBERİ</div>
            <h1 className="math-hero-title">8 Temel Görsel Kart &amp; Sınav Tuzakları</h1>
          </div>
          <div className="math-filter-pills" role="tablist" aria-label="Formül kategorileri">
            {(
              [
                { id: "all", label: "Tümü" },
                { id: "trig", label: "Trigonometri" },
                { id: "expln", label: "eˣ & ln x" },
                { id: "brothers", label: "3 Kardeş" },
                { id: "other", label: "İntegral Teknikleri" }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={group === tab.id}
                className={`math-filter-pill${group === tab.id ? " is-active" : ""}`}
                onClick={() => setGroup(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="math-formula-grid">
        {/* 1. SIN-COS WHEEL */}
        {show("trig") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>1. Sin–Cos Saat Çarkı</h2>
              <Badge variant="neutral">↻ Türev · ↺ İntegral</Badge>
            </div>
            <div className="math-svg-box">
              <svg viewBox="0 0 290 226" width="265" height="206" aria-label="Sin-Cos Saat Çarkı">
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

                <path d="M 196 90 A 54 54 0 0 0 166 62" fill="none" stroke="var(--text-muted)" strokeWidth="1.8" strokeDasharray="4,2.5" markerEnd="url(#mf-ao)" />
                <path d="M 166 162 A 54 54 0 0 0 196 134" fill="none" stroke="var(--text-muted)" strokeWidth="1.8" strokeDasharray="4,2.5" markerEnd="url(#mf-ao)" />
                <path d="M 94 134 A 54 54 0 0 0 124 162" fill="none" stroke="var(--text-muted)" strokeWidth="1.8" strokeDasharray="4,2.5" markerEnd="url(#mf-ao)" />
                <path d="M 124 62 A 54 54 0 0 0 94 90" fill="none" stroke="var(--text-muted)" strokeWidth="1.8" strokeDasharray="4,2.5" markerEnd="url(#mf-ao)" />

                <circle cx="145" cy="112" r="36" fill="var(--canvas)" stroke="var(--border)" strokeWidth="1.2" />
                <text x="145" y="105" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--accent)">↻ TÜREV</text>
                <text x="145" y="116" textAnchor="middle" fontSize="7.5" fill="var(--text-muted)">Saat yönü</text>
                <text x="145" y="129" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--text-secondary)">↺ İNTEGRAL</text>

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
                        fill={active ? "var(--accent)" : "var(--surface)"}
                        stroke={active ? "var(--accent)" : idx >= 2 ? "#e5534b" : "var(--border)"}
                        strokeWidth={active ? 2 : 1.5}
                      />
                      <text
                        x={node.x + node.w / 2}
                        y={node.y + 20}
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="700"
                        fill={active ? "#141413" : idx >= 2 ? "#e5534b" : "var(--text-primary)"}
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
            <div className="math-f-note">
              <b>Katsayı Hilesi:</b> <MathInline tex="\sin(kx), \cos(kx)" /> için türevde <MathInline tex="k" /> ile <b>çarp</b>, integralde <MathInline tex="k" />&apos;ya <b>böl</b>. Örn: <MathInline tex="\int \cos(4x)\,dx = \frac{1}{4}\sin(4x)+C" />
            </div>
          </section>
        )}

        {/* 2. MAGIC TRIANGLES */}
        {show("trig") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>2. Sihirli Üçgenler (Tan, Sec, Cot, Csc)</h2>
              <Badge variant="neutral">1 köşeyi kapat</Badge>
            </div>
            <div className="math-svg-box">
              <svg viewBox="0 0 300 156" width="290" height="150" aria-label="Sihirli Üçgenler">
                <polygon points="75,24 22,122 128,122" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
                <text x="75" y="92" textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--accent)">+</text>
                <text x="75" y="106" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="var(--accent)">ARTI ÜÇGENİ</text>
                <rect x="47" y="6" width="56" height="24" rx="5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.5" />
                <text x="75" y="22" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">tan x</text>
                <rect x="2" y="110" width="52" height="24" rx="5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.5" />
                <text x="28" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">sec x</text>
                <rect x="96" y="110" width="52" height="24" rx="5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.5" />
                <text x="122" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">sec x</text>
                <text x="75" y="148" textAnchor="middle" fontSize="7.8" fill="var(--text-muted)">(tan x)&apos; = sec²x · (sec x)&apos; = sec x tan x</text>

                <polygon points="225,24 172,122 278,122" fill="rgba(229,83,75,0.08)" stroke="#e5534b" strokeWidth="2" strokeLinejoin="round" />
                <text x="225" y="92" textAnchor="middle" fontSize="20" fontWeight="800" fill="#e5534b">−</text>
                <text x="225" y="106" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#e5534b">&ldquo;CO-&rdquo; EKSİ ÜÇGENİ</text>
                <rect x="197" y="6" width="56" height="24" rx="5" fill="var(--surface)" stroke="#e5534b" strokeWidth="1.5" />
                <text x="225" y="22" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">cot x</text>
                <rect x="152" y="110" width="52" height="24" rx="5" fill="var(--surface)" stroke="#e5534b" strokeWidth="1.5" />
                <text x="178" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">csc x</text>
                <rect x="246" y="110" width="52" height="24" rx="5" fill="var(--surface)" stroke="#e5534b" strokeWidth="1.5" />
                <text x="272" y="126" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">csc x</text>
                <text x="225" y="148" textAnchor="middle" fontSize="7.8" fill="#e5534b">(cot x)&apos; = −csc²x · (csc x)&apos; = −csc x cot x</text>
              </svg>
            </div>
            <div className="math-f-note is-warn">
              <AlertTriangle size={14} />
              <span><b>&ldquo;C&rdquo; Kuralı:</b> Adı <b>C</b> ile başlayan (<code>cos, cot, csc, arccos</code>) tüm türevler <b>eksi (−)</b> alır.</span>
            </div>
            <div className="math-f-note">
              <MathInline tex="\int \tan x\,dx = -\ln|\cos x| + C" /> &nbsp;·&nbsp; <MathInline tex="\int \cot x\,dx = \ln|\sin x| + C" />
            </div>
          </section>
        )}

        {/* 3. EXPONENTIAL */}
        {show("expln") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>3. Üstel (<MathInline tex="e^{kx}" /> ve <MathInline tex="a^x" />)</h2>
              <Badge variant="neutral">Türevde çarp · İntegralde böl</Badge>
            </div>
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
                  className={`math-filter-pill${expId === p.id ? " is-active" : ""}`}
                  onClick={() => setExpId(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="math-f-live-box">
              <span><b>Fonksiyon:</b> <MathInline tex={activeExp.fn} /></span>
              <span><b>Türev:</b> <MathInline tex={activeExp.deriv} /></span>
              <span><b>İntegral:</b> <MathInline tex={activeExp.integ} /></span>
            </div>
          </section>
        )}

        {/* 4. LOGARITHM */}
        {show("expln") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>4. Logaritma (<MathInline tex="\ln x" />) ve <MathInline tex="\frac{1}{x}" /> Köprüsü</h2>
              <Badge variant="warning">Büyük Tuzağa Dikkat</Badge>
            </div>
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
                <rect x="14" y="16" width="72" height="36" rx="7" fill="var(--canvas)" stroke="var(--border)" strokeWidth="1.5" />
                <text x="50" y="39" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text-primary)">ln |x|</text>
                <rect x="194" y="16" width="72" height="36" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
                <text x="230" y="39" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--accent)">1 / x</text>
                <path d="M 88 23 Q 140 5 189 23" fill="none" stroke="var(--accent)" strokeWidth="2" markerEnd="url(#mf-ag2)" />
                <text x="140" y="12" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="var(--accent)">TÜREV</text>
                <path d="M 192 46 Q 140 64 91 46" fill="none" stroke="var(--text-muted)" strokeWidth="2" markerEnd="url(#mf-ao2)" />
                <text x="140" y="65" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="var(--text-muted)">İNTEGRAL</text>
              </svg>
            </div>
            <div className="math-f-note is-warn">
              <AlertTriangle size={14} />
              <span>
                <b>Tuzak:</b> <MathInline tex="\int \ln x\,dx \neq \frac{1}{x}" /> ! Doğrusu:{" "}
                <MathInline tex="\int \ln x\,dx = x\ln x - x + C" /> <i>(&ldquo;x&apos;i yanına al, x&apos;i çıkar&rdquo;)</i>
              </span>
            </div>
            <div className="math-f-note">
              <div>• <MathInline tex="(\ln|u|)' = \dfrac{u'}{u}" /> (içinin türevi üste, kendisi alta)</div>
              <div>• <MathInline tex="\int \frac{f'(x)}{f(x)}\,dx = \ln|f(x)| + C" /></div>
            </div>
          </section>
        )}

        {/* 5. 3 BROTHERS */}
        {show("brothers") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>5. &ldquo;3 Kardeş&rdquo; Haritası</h2>
              <Badge variant="neutral">Kök ve işaret farkı</Badge>
            </div>
            <div className="math-bro-stack">
              <div className="math-bro-item">
                <div className="math-bro-head">
                  <span>1. Kök YOK · ARTI (+)</span>
                  <Badge variant="success">arctan</Badge>
                </div>
                <MathInline tex="\int \frac{1}{a^2 + x^2}\,dx = \frac{1}{a}\arctan\!\left(\frac{x}{a}\right) + C" display />
                <div className="math-bro-sub">Türev: <MathInline tex="(\arctan x)' = \frac{1}{1+x^2}" /> · <i>t harfi + işaretine benzer</i></div>
              </div>
              <div className="math-bro-item">
                <div className="math-bro-head">
                  <span>2. Kök VAR · EKSİ (−)</span>
                  <Badge variant="success">arcsin</Badge>
                </div>
                <MathInline tex="\int \frac{1}{\sqrt{a^2 - x^2}}\,dx = \arcsin\!\left(\frac{x}{a}\right) + C" display />
                <div className="math-bro-sub">Türev: <MathInline tex="(\arcsin x)' = \frac{1}{\sqrt{1-x^2}}" /> · <i>Başında <MathInline tex="\frac{1}{a}" /> YOK!</i></div>
              </div>
              <div className="math-bro-item is-trap">
                <div className="math-bro-head">
                  <span>3. Kök YOK · EKSİ (−)</span>
                  <Badge variant="warning">TUZAK!</Badge>
                </div>
                <MathInline tex="\int \frac{1}{1 - x^2}\,dx = \frac{1}{2}\ln\left|\frac{1+x}{1-x}\right| + C" display />
                <div className="math-bro-sub">Bu <MathInline tex="\arctan" /> değildir! <MathInline tex="(1-x)(1+x)" /> diye basit kesirlere ayır.</div>
              </div>
            </div>
          </section>
        )}

        {/* 6. HYPERBOLIC */}
        {show("other") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>6. Hiperbolik İkiz (<MathInline tex="\sinh \leftrightarrow \cosh" />)</h2>
              <Badge variant="neutral">Eksi yok</Badge>
            </div>
            <div className="math-f-note">
              <div>• <MathInline tex="(\sinh x)' = \cosh x" /> &nbsp;·&nbsp; <MathInline tex="(\cosh x)' = \sinh x" /> <i>(İntegralde de aynen!)</i></div>
              <div>• <MathInline tex="\cosh x + \sinh x = e^x" /> &nbsp;·&nbsp; <MathInline tex="\cosh x - \sinh x = e^{-x}" /></div>
              <div>• <MathInline tex="\cosh^2 x - \sinh^2 x = 1" /></div>
            </div>
          </section>
        )}

        {/* 7. TRIG SUB */}
        {show("other") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>7. Köklü İntegralde 3 Kutu (6.3)</h2>
              <Badge variant="neutral">Trig yerine koyma</Badge>
            </div>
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

        {/* 8. LAPTE */}
        {show("other") && (
          <section className="math-f-card">
            <div className="math-f-head">
              <h2>8. Kısmi İntegrasyon: LAPTE</h2>
              <Badge variant="neutral">Soldaki u seçilir</Badge>
            </div>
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
            <div className="math-f-note">
              <MathInline tex="\int u\,dv = uv - \int v\,du" /> · Örn: <MathInline tex="\int x\ln x\,dx \Rightarrow u = \ln x" />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
