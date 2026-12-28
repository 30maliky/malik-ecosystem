import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

function renderTex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false
    });
  } catch {
    return tex;
  }
}

/**
 * Renders inline ($...$) and block ($$...$$) LaTeX expressions safely using KaTeX.
 * Also supports safe structural tags (<p>, <ol>, <ul>, <li>, <b>, <i>, <br>, <div class="math-block">)
 * used by the structured MATH 101 question bank.
 */
function renderMathHtml(input: string): string {
  // Strip any script/style/event attributes defensively
  let safe = input
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, "");

  // 1. Display math $$...$$
  safe = safe.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => renderTex(tex, true));

  // 2. Inline math $...$
  safe = safe.replace(/\$([^$\n]+?)\$/g, (_m, tex: string) => renderTex(tex, false));

  return safe;
}

export function MathRichText({
  content,
  className
}: {
  content: string;
  className?: string;
}) {
  const html = useMemo(() => renderMathHtml(content), [content]);
  return (
    <div
      className={className ? `math-rich ${className}` : "math-rich"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function MathInline({ tex, display = false }: { tex: string; display?: boolean }) {
  const html = useMemo(() => renderTex(tex, display), [tex, display]);
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
