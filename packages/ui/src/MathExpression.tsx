import { Fragment, useMemo, useState, type ReactNode } from "react";
import katex from "katex";
import { Tooltip } from "./Tooltip.js";

export interface MathGlossaryEntry {
  /** LaTeX symbol or expression (e.g. "\\vec{\\tau}", "I", "\\sum \\vec{F} = m\\vec{a}"). */
  symbol: string;
  /** Short conceptual label (e.g. "Tork", "Eylemsizlik Momenti"). */
  label?: string;
  /** Human-readable explanation shown on hover. */
  meaning: string;
  /** Optional SI or domain unit (e.g. "N·m", "kg·m²", "rad/s²"). */
  unit?: string;
}

export type MathExpressionVariant = "inline" | "pill" | "display";

export interface MathExpressionProps {
  /** Raw LaTeX expression (without surrounding $ or $$). */
  latex: string;
  /** Render as block-level display equation. Overrides variant to "display" when true. */
  display?: boolean;
  /** Visual presentation style. Default: "inline" (or "display" if display=true). */
  variant?: MathExpressionVariant;
  /** Optional short label/concept title displayed in tooltip or display header. */
  label?: string;
  /** Semantic meaning / explanation shown in rich Tooltip on hover (and below display equations if desired). */
  meaning?: string;
  /** Optional unit badge (e.g. "N·m", "J", "kg·m²"). */
  unit?: string;
  /** Optional glossary for automatic symbol/formula meaning resolution when meaning is not passed explicitly. */
  glossary?: MathGlossaryEntry[];
  /** Show a copy-LaTeX button in display mode. */
  copyable?: boolean;
  className?: string;
}

export type SpecialTermKind = "term" | "law" | "unit" | "symbol" | "code";

export interface SpecialTermProps {
  children: ReactNode;
  kind?: SpecialTermKind;
  /** Optional short category or heading shown in tooltip header. */
  meta?: string;
  /** Explanation shown in rich Tooltip on hover. */
  meaning?: string;
  /** Optional LaTeX symbol rendered inside tooltip header. */
  symbol?: string;
  className?: string;
}

export interface RichTextProps {
  text: string;
  /** Optional domain/topic glossary for automatic math hover meanings. */
  glossary?: MathGlossaryEntry[];
  /** Default visual style for inline $...$ expressions. */
  mathVariant?: "inline" | "pill";
  className?: string;
}

/**
 * Built-in ecosystem-wide fallback glossary for common mathematics, calculus,
 * mechanics, and rotational dynamics expressions.
 * Hub-specific glossaries passed via props always take priority over this list.
 */
export const BUILTIN_MATH_GLOSSARY: MathGlossaryEntry[] = [
  { symbol: "\\sum \\vec{F} = m\\vec{a}", label: "Newton'un 2. Yasası", meaning: "Cisme etkiyen net kuvvet, kütle ile doğrusal ivmenin çarpımına eşittir.", unit: "N" },
  { symbol: "\\sum F = ma", label: "Newton'un 2. Yasası", meaning: "Doğrusal net kuvvet kütle ile ivmenin çarpımına eşittir.", unit: "N" },
  { symbol: "\\sum \\tau_z = I\\alpha_z", label: "Dönme için Newton'un 2. Yasası", meaning: "Eksen etrafındaki net tork, eylemsizlik momenti ile açısal ivmenin çarpımına eşittir.", unit: "N·m" },
  { symbol: "\\sum \\vec{\\tau} = I\\vec{\\alpha}", label: "Dönme Dinamiği Temel Denklemi", meaning: "Net tork, eylemsizlik momenti ile açısal ivmenin çarpımına eşittir.", unit: "N·m" },
  { symbol: "\\vec{\\tau} = \\vec{r} \\times \\vec{F}", label: "Tork Vektörü", meaning: "Konum vektörü ile kuvvet vektörünün vektörel çarpımı; döndürme etkisini verir.", unit: "N·m" },
  { symbol: "I = \\sum m_i r_i^2", label: "Eylemsizlik Momenti", meaning: "Kütlenin dönme ekseninden uzaklığına göre dağılımı; dönmeye karşı ataleti ölçer.", unit: "kg·m²" },
  { symbol: "K = \\frac{1}{2}mv^2", label: "Öteleme Kinetik Enerjisi", meaning: "Doğrusal hareket eden kütlenin sahip olduğu hareket enerjisi.", unit: "J" },
  { symbol: "K = \\frac{1}{2}I\\omega^2", label: "Dönme Kinetik Enerjisi", meaning: "Dönen rijit cismin açısal hızından kaynaklanan hareket enerjisi.", unit: "J" },
  { symbol: "\\vec{p} = m\\vec{v}", label: "Doğrusal Momentum", meaning: "Kütle ile hız vektörünün çarpımı; hareket miktarını ifade eder.", unit: "kg·m/s" },
  { symbol: "\\vec{L} = \\vec{r} \\times \\vec{p}", label: "Açısal Momentum", meaning: "Konum vektörü ile doğrusal momentumun vektörel çarpımı.", unit: "kg·m²/s" },
  { symbol: "\\vec{L} = I\\vec{\\omega}", label: "Rijit Cisim Açısal Momentumu", meaning: "Simetri ekseni etrafında dönen cismin eylemsizlik momenti ile açısal hızının çarpımı.", unit: "kg·m²/s" },
  { symbol: "W = \\int F_x dx", label: "Doğrusal İş", meaning: "Değişken kuvvetin yol boyunca yaptığı toplam iş.", unit: "J" },
  { symbol: "W = \\int \\tau_z d\\theta", label: "Dönme İşi", meaning: "Torkun açısal yer değiştirme boyunca yaptığı iş.", unit: "J" },
  { symbol: "P = Fv", label: "Anlık Güç", meaning: "Kuvvetin birim zamanda aktardığı enerji (iş yapma hızı).", unit: "W" },
  { symbol: "P = \\tau_z \\omega_z", label: "Dönme Gücü", meaning: "Tork ile açısal hızın çarpımı; dönme sistemindeki anlık güç.", unit: "W" },
  { symbol: "\\vec{\\tau}", label: "Tork", meaning: "Kuvvetin bir eksen etrafında oluşturduğu döndürme etkisi.", unit: "N·m" },
  { symbol: "\\tau", label: "Tork", meaning: "Kuvvetin döndürme etkisi (skaler bileşen).", unit: "N·m" },
  { symbol: "\\tau_z", label: "z-Ekseni Torku", meaning: "Dönme ekseni (z) doğrultusundaki tork bileşeni.", unit: "N·m" },
  { symbol: "\\vec{F}", label: "Kuvvet Vektörü", meaning: "Cismin hareket durumunu değiştiren vektörel etki.", unit: "N" },
  { symbol: "\\vec{r}", label: "Konum Vektörü", meaning: "Referans (dönme) noktasından kuvvetin uygulama noktasına çizilen vektör.", unit: "m" },
  { symbol: "\\vec{v}", label: "Hız Vektörü", meaning: "Konumun zamana göre değişim oranı (yönlü).", unit: "m/s" },
  { symbol: "\\vec{a}", label: "İvme Vektörü", meaning: "Hızın zamana göre değişim oranı.", unit: "m/s²" },
  { symbol: "\\vec{p}", label: "Doğrusal Momentum", meaning: "Kütle ile hız vektörünün çarpımı.", unit: "kg·m/s" },
  { symbol: "\\vec{L}", label: "Açısal Momentum", meaning: "Dönme hareketinin momentum ölçüsü.", unit: "kg·m²/s" },
  { symbol: "\\vec{\\omega}", label: "Açısal Hız Vektörü", meaning: "Dönme hızı ve sağ el kuralıyla belirlenen dönme ekseni yönü.", unit: "rad/s" },
  { symbol: "\\omega", label: "Açısal Hız", meaning: "Birim zamanda taranan açı miktarı (dθ/dt).", unit: "rad/s" },
  { symbol: "\\alpha", label: "Açısal İvme", meaning: "Açısal hızın zamana göre değişim oranı (dω/dt).", unit: "rad/s²" },
  { symbol: "\\theta", label: "Açısal Konum", meaning: "Referans eksenine göre dönme açısı.", unit: "rad" },
  { symbol: "I", label: "Eylemsizlik Momenti", meaning: "Cismin dönme hareketindeki değişikliğe karşı gösterdiği direnç.", unit: "kg·m²" },
  { symbol: "m", label: "Kütle", meaning: "Cismin doğrusal ivmelenmeye karşı gösterdiği atalet ölçüsü.", unit: "kg" },
  { symbol: "g", label: "Yerçekimi İvmesi", meaning: "Dünya yüzeyinde serbest düşme ivmesi (≈ 9.81 m/s²).", unit: "m/s²" },
  { symbol: "\\mu", label: "Sürtünme Katsayısı", meaning: "İki yüzey arasındaki sürtünme direncini belirleyen boyutsuz katsayı." },
  { symbol: "\\rho", label: "Özkütle (Yoğunluk)", meaning: "Birim hacimdeki kütle miktarı (m/V).", unit: "kg/m³" },
  { symbol: "\\Delta", label: "Değişim (Delta)", meaning: "Son değer ile ilk değer arasındaki fark (son − ilk)." },
  { symbol: "\\sum", label: "Toplam (Sigma)", meaning: "Belirtilen tüm terimlerin cebirsel veya vektörel toplamı." }
];

function normalizeLatex(expr: string): string {
  return expr
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\\left|\\right/g, "")
    .replace(/\\,/g, " ")
    .replace(/\s*([=+\-,])\s*/g, "$1");
}

function renderLatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false
    });
  } catch {
    return expr;
  }
}

/**
 * Looks up semantic meaning for a LaTeX expression from an optional custom glossary first,
 * then falls back to BUILTIN_MATH_GLOSSARY.
 */
export function lookupMathMeaning(
  latex: string,
  glossary?: MathGlossaryEntry[]
): MathGlossaryEntry | undefined {
  const norm = normalizeLatex(latex);
  if (!norm) return undefined;

  if (glossary && glossary.length > 0) {
    const exact = glossary.find((g) => normalizeLatex(g.symbol) === norm);
    if (exact) return exact;
  }

  return BUILTIN_MATH_GLOSSARY.find((g) => normalizeLatex(g.symbol) === norm);
}

function renderPlainRich(input: string, depth = 0): ReactNode[] {
  if (!input) return [];
  if (depth > 3) return [input];

  // Tooltip/label-safe rich renderer: renders KaTeX, bold, italic, code, and special-term text without nested Tooltips.
  const regex = /(\$\$[\s\S]+?\$\$|\[\[[^\]\n]+?\]\]|\$[^$\n]+?\$|\*\*[^*\n]+?\*\*|\*[^\s*\n](?:[^*\n]*?[^\s*\n])?\*|`[^`\n]+?`)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > last) {
      out.push(<Fragment key={`pt-${key++}`}>{input.slice(last, match.index)}</Fragment>);
    }

    const raw = match[0];

    if (raw.startsWith("$$") && raw.endsWith("$$")) {
      const parsed = parseAnnotatedMath(raw.slice(2, -2));
      out.push(
        <span
          key={`pdm-${key++}`}
          className="ui-math is-inline"
          dangerouslySetInnerHTML={{ __html: renderLatex(parsed.latex, false) }}
        />
      );
    } else if (raw.startsWith("[[") && raw.endsWith("]]")) {
      const parsed = parseSpecialTermToken(raw.slice(2, -2));
      out.push(
        <span key={`pst-${key++}`} className={`ui-term ui-term-${parsed.kind}`}>
          {renderPlainRich(parsed.text, depth + 1)}
        </span>
      );
    } else if (raw.startsWith("$") && raw.endsWith("$")) {
      const parsed = parseAnnotatedMath(raw.slice(1, -1));
      out.push(
        <span
          key={`pim-${key++}`}
          className="ui-math is-inline"
          dangerouslySetInnerHTML={{ __html: renderLatex(parsed.latex, false) }}
        />
      );
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      out.push(
        <strong key={`pb-${key++}`} className="ui-richtext-strong">
          {renderPlainRich(raw.slice(2, -2), depth + 1)}
        </strong>
      );
    } else if (raw.startsWith("*") && raw.endsWith("*") && raw.length > 2) {
      out.push(
        <em key={`pi-${key++}`}>
          {renderPlainRich(raw.slice(1, -1), depth + 1)}
        </em>
      );
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      out.push(
        <span key={`pc-${key++}`} className="ui-term ui-term-code">
          {raw.slice(1, -1)}
        </span>
      );
    }

    last = match.index + raw.length;
  }

  if (last < input.length) {
    out.push(<Fragment key={`pt-${key++}`}>{input.slice(last)}</Fragment>);
  }

  return out;
}

function MathTooltipContent({
  label,
  meaning,
  unit,
  symbolHtml
}: {
  label?: string;
  meaning: string;
  unit?: string;
  symbolHtml?: string;
}) {
  return (
    <span className="ui-math-tip">
      {(label || unit || symbolHtml) && (
        <span className="ui-math-tip-head">
          {symbolHtml && (
            <span
              className="ui-math-tip-sym"
              dangerouslySetInnerHTML={{ __html: symbolHtml }}
            />
          )}
          {label && <span className="ui-math-tip-label">{renderPlainRich(label)}</span>}
          {unit && <span className="ui-math-tip-unit">{unit}</span>}
        </span>
      )}
      <span className="ui-math-tip-body">{renderPlainRich(meaning)}</span>
    </span>
  );
}

/**
 * Ecosystem-wide mathematical expression component powered by KaTeX.
 * Adds semantic hover meaning, unit badges, crisp inline/pill/display styling,
 * and automatic glossary lookup across all hubs.
 */
export function MathExpression({
  latex,
  display = false,
  variant,
  label,
  meaning,
  unit,
  glossary,
  copyable = false,
  className
}: MathExpressionProps) {
  const [copied, setCopied] = useState(false);
  const resolvedVariant: MathExpressionVariant = display ? "display" : variant ?? "inline";
  const isDisplay = resolvedVariant === "display";

  const matched = useMemo(
    () => (!meaning ? lookupMathMeaning(latex, glossary) : undefined),
    [latex, meaning, glossary]
  );

  const finalLabel = label ?? matched?.label;
  const finalMeaning = meaning ?? matched?.meaning;
  const finalUnit = unit ?? matched?.unit;

  const html = useMemo(() => renderLatex(latex, isDisplay), [latex, isDisplay]);

  if (isDisplay) {
    const showBar = Boolean(label || unit);
    return (
      <div className={`ui-math-display-wrap${className ? ` ${className}` : ""}`}>
        {showBar && (
          <div className="ui-math-display-bar">
            <span className="ui-math-display-label">{label ? renderPlainRich(label) : ""}</span>
            <span className="ui-math-display-actions">
              {unit && <span className="ui-math-unit-tag">{unit}</span>}
              {copyable && (
                <button
                  type="button"
                  className="ui-math-copy-btn"
                  onClick={() => {
                    void navigator.clipboard?.writeText(latex.trim());
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1400);
                  }}
                >
                  {copied ? "Kopyalandı" : "LaTeX"}
                </button>
              )}
            </span>
          </div>
        )}
        {!showBar && copyable && (
          <button
            type="button"
            className="ui-math-copy-btn ui-math-copy-float"
            onClick={() => {
              void navigator.clipboard?.writeText(latex.trim());
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1400);
            }}
          >
            {copied ? "Kopyalandı" : "LaTeX"}
          </button>
        )}
        <div
          className="ui-math-display"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {meaning && (
          <div className="ui-math-display-meaning">
            <RichText text={meaning} glossary={glossary} />
          </div>
        )}
      </div>
    );
  }

  const cls = [
    "ui-math",
    resolvedVariant === "pill" ? "is-pill" : "is-inline",
    finalMeaning ? "has-meaning" : "",
    className || ""
  ]
    .filter(Boolean)
    .join(" ");

  const node = (
    <span
      className={cls}
      tabIndex={finalMeaning ? 0 : undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );

  if (!finalMeaning) {
    return node;
  }

  return (
    <Tooltip
      placement="top"
      delayMs={140}
      content={
        <MathTooltipContent
          label={finalLabel}
          meaning={finalMeaning}
          unit={finalUnit}
        />
      }
    >
      {node}
    </Tooltip>
  );
}

/**
 * Semantic special-expression component for domain terms, laws/principles,
 * SI units, symbols, and inline technical tokens — with optional rich Tooltip meaning.
 */
export function SpecialTerm({
  children,
  kind = "term",
  meta,
  meaning,
  symbol,
  className
}: SpecialTermProps) {
  const symbolHtml = useMemo(
    () => (symbol ? renderLatex(symbol, false) : undefined),
    [symbol]
  );

  const cls = [
    "ui-term",
    `ui-term-${kind}`,
    meaning ? "has-meaning" : "",
    className || ""
  ]
    .filter(Boolean)
    .join(" ");

  const el = (
    <span className={cls} tabIndex={meaning ? 0 : undefined}>
      {children}
    </span>
  );

  if (!meaning) {
    return el;
  }

  const defaultMeta =
    kind === "law"
      ? "Yasa / İlke"
      : kind === "unit"
        ? "Birim"
        : kind === "symbol"
          ? "Sembol"
          : kind === "code"
            ? "İfade"
            : "Kavram";

  return (
    <Tooltip
      placement="top"
      delayMs={140}
      content={
        <MathTooltipContent
          label={meta || defaultMeta}
          meaning={meaning}
          symbolHtml={symbolHtml}
        />
      }
    >
      {el}
    </Tooltip>
  );
}

/**
 * Parses explicit `$latex :: meaning | unit$` or `$latex :: meaning$` syntax.
 */
function parseAnnotatedMath(raw: string): { latex: string; meaning?: string; unit?: string } {
  const sepIdx = raw.indexOf("::");
  if (sepIdx === -1) {
    return { latex: raw.trim() };
  }
  const latex = raw.slice(0, sepIdx).trim();
  const rest = raw.slice(sepIdx + 2).trim();
  const pipeIdx = rest.lastIndexOf("|");
  if (pipeIdx !== -1) {
    const meaning = rest.slice(0, pipeIdx).trim();
    const unit = rest.slice(pipeIdx + 1).trim();
    return { latex, meaning: meaning || undefined, unit: unit || undefined };
  }
  return { latex, meaning: rest || undefined };
}

/**
 * Parses `[[term :: meaning | meta]]` and optional kind prefixes:
 * `[[yasa:...]]`, `[[law:...]]`, `[[birim:...]]`, `[[unit:...]]`, `[[sembol:...]]`, `[[symbol:...]]`.
 */
function parseSpecialTermToken(raw: string): {
  kind: SpecialTermKind;
  text: string;
  meaning?: string;
  meta?: string;
} {
  let content = raw.trim();
  let kind: SpecialTermKind = "term";

  const prefixMatch = /^(yasa|law|birim|unit|sembol|symbol|kod|code):/i.exec(content);
  if (prefixMatch && prefixMatch[1]) {
    const p = prefixMatch[1].toLowerCase();
    if (p === "yasa" || p === "law") kind = "law";
    else if (p === "birim" || p === "unit") kind = "unit";
    else if (p === "sembol" || p === "symbol") kind = "symbol";
    else if (p === "kod" || p === "code") kind = "code";
    content = content.slice(prefixMatch[0].length).trim();
  }

  const sepIdx = content.indexOf("::");
  if (sepIdx === -1) {
    return { kind, text: content };
  }

  const text = content.slice(0, sepIdx).trim();
  const rest = content.slice(sepIdx + 2).trim();
  const pipeIdx = rest.lastIndexOf("|");
  if (pipeIdx !== -1) {
    return {
      kind,
      text,
      meaning: rest.slice(0, pipeIdx).trim() || undefined,
      meta: rest.slice(pipeIdx + 1).trim() || undefined
    };
  }
  return { kind, text, meaning: rest || undefined };
}

function renderInlineRich(
  input: string,
  glossary: MathGlossaryEntry[] | undefined,
  mathVariant: "inline" | "pill",
  depth = 0
): ReactNode[] {
  if (!input) return [];
  if (depth > 4) return [input];

  // Order matters: display math ($$), special term ([[...]]), inline math ($), bold (**), italic (*), inline code (`)
  const regex = /(\$\$[\s\S]+?\$\$|\[\[[^\]\n]+?\]\]|\$[^$\n]+?\$|\*\*[^*\n]+?\*\*|\*[^\s*\n](?:[^*\n]*?[^\s*\n])?\*|`[^`\n]+?`)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > last) {
      out.push(<Fragment key={`t-${key++}`}>{input.slice(last, match.index)}</Fragment>);
    }

    const raw = match[0];

    if (raw.startsWith("$$") && raw.endsWith("$$")) {
      const parsed = parseAnnotatedMath(raw.slice(2, -2));
      out.push(
        <MathExpression
          key={`dm-${key++}`}
          latex={parsed.latex}
          display
          meaning={parsed.meaning}
          unit={parsed.unit}
          glossary={glossary}
        />
      );
    } else if (raw.startsWith("[[") && raw.endsWith("]]")) {
      const parsed = parseSpecialTermToken(raw.slice(2, -2));
      out.push(
        <SpecialTerm
          key={`st-${key++}`}
          kind={parsed.kind}
          meaning={parsed.meaning}
          meta={parsed.meta}
        >
          {renderInlineRich(parsed.text, glossary, mathVariant, depth + 1)}
        </SpecialTerm>
      );
    } else if (raw.startsWith("$") && raw.endsWith("$")) {
      const parsed = parseAnnotatedMath(raw.slice(1, -1));
      out.push(
        <MathExpression
          key={`im-${key++}`}
          latex={parsed.latex}
          variant={mathVariant}
          meaning={parsed.meaning}
          unit={parsed.unit}
          glossary={glossary}
        />
      );
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      out.push(
        <strong key={`b-${key++}`} className="ui-richtext-strong">
          {renderInlineRich(raw.slice(2, -2), glossary, mathVariant, depth + 1)}
        </strong>
      );
    } else if (raw.startsWith("*") && raw.endsWith("*") && raw.length > 2) {
      out.push(
        <em key={`em-${key++}`}>
          {renderInlineRich(raw.slice(1, -1), glossary, mathVariant, depth + 1)}
        </em>
      );
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      out.push(
        <SpecialTerm key={`c-${key++}`} kind="code">
          {raw.slice(1, -1)}
        </SpecialTerm>
      );
    }

    last = match.index + raw.length;
  }

  if (last < input.length) {
    out.push(<Fragment key={`t-${key++}`}>{input.slice(last)}</Fragment>);
  }

  return out;
}

/**
 * Ecosystem-wide rich prose renderer with recursive support for:
 * - Inline & display KaTeX math (`$...$`, `$$...$$`, `$latex :: meaning | unit$`)
 * - Semantic special terms (`[[terim :: açıklama]]`, `[[yasa:...]]`, `[[birim:...]]`)
 * - Nested bold (`**tork ($\vec{\tau}$)**`) and inline code (`` `...` ``)
 * - Automatic hover meanings from hub/topic glossary + built-in math dictionary.
 */
export function RichText({
  text,
  glossary,
  mathVariant = "inline",
  className
}: RichTextProps) {
  const nodes = useMemo(
    () => renderInlineRich(text, glossary, mathVariant, 0),
    [text, glossary, mathVariant]
  );
  return <span className={className}>{nodes}</span>;
}
