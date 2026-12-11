import { useState } from "react";

interface CodeSnippetProps {
  code: string;
}

/**
 * Minimalist collapsible JSX code snippet bar with 1-click clipboard copy.
 * Sits cleanly at the bottom of a `.uk-section` card with a full-bleed 1px top divider.
 */
export function CodeSnippet({ code }: CodeSnippetProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    void navigator.clipboard?.writeText(code.trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="uk-code-wrap">
      <div className="uk-code-bar">
        <button
          type="button"
          className="uk-code-toggle"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            width="13"
            height="13"
            aria-hidden="true"
          >
            <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{open ? "Kodu Gizle" : "Kodu Göster"}</span>
        </button>

        <button
          type="button"
          className={`uk-code-copy ${copied ? "is-copied" : ""}`}
          onClick={handleCopy}
        >
          {copied ? (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" width="13" height="13" aria-hidden="true">
              <path d="M3.5 8.5l3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" width="13" height="13" aria-hidden="true">
              <rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.4" />
              <path d="M10.5 5.5V4a1.2 1.2 0 00-1.2-1.2H4A1.2 1.2 0 002.8 4v5.3A1.2 1.2 0 004 10.5h1.5" />
            </svg>
          )}
          <span>{copied ? "Kopyalandı" : "Kopyala"}</span>
        </button>
      </div>

      {open && (
        <pre className="uk-code-pre">
          <code>{code.trim()}</code>
        </pre>
      )}
    </div>
  );
}
