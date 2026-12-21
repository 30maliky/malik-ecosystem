import { useEffect, useRef, useState, type TextareaHTMLAttributes } from "react";
import { Scroll } from "../Scroll.js";
import { getCharCountTone } from "./inputUtils.js";

/* ===== Textarea with auto-resize, integrated footer bar, copy & clear ===== */
export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
  showCount?: boolean;
  /** Automatically grows textarea height to fit content (hides browser resize handle). Default: true. */
  autoResize?: boolean;
  /** Show a 1-click copy action in the integrated footer when non-empty. */
  copyable?: boolean;
  /** Optional clear callback showing a mini "Temizle" action when non-empty. */
  onClear?: () => void;
}

export function Textarea({
  hasError = false,
  showCount = false,
  autoResize = true,
  copyable = false,
  onClear,
  maxLength,
  value,
  className = "",
  ...rest
}: TextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const strValue = typeof value === "string" ? value : "";
  const currentLength = strValue.length;
  const countTone = getCharCountTone(currentLength, maxLength);

  useEffect(() => {
    if (!autoResize) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [strValue, autoResize]);

  const showFooter = (showCount && maxLength !== undefined) || copyable || Boolean(onClear);

  function handleCopy() {
    if (!strValue || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(strValue).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  }

  return (
    <div
      className={`ui-textarea-box ${hasError ? "has-error" : ""} ${rest.disabled ? "is-disabled" : ""}`}
    >
      <Scroll className="ui-textarea-scroll">
        <textarea
          ref={textareaRef}
          className={`ui-textarea ${autoResize ? "is-auto" : ""} ${className}`.trim()}
          maxLength={maxLength}
          value={value}
          spellCheck={false}
          {...rest}
        />
      </Scroll>
      {showFooter && (
        <div className="ui-textarea-footer">
          <div className="ui-textarea-footer-left">
            {showCount && maxLength !== undefined && (
              <span className={`ui-char-count ${countTone}`}>
                {currentLength} / {maxLength}
              </span>
            )}
          </div>
          <div className="ui-textarea-footer-actions">
            {copyable && currentLength > 0 && (
              <button type="button" className="ui-textarea-action" onClick={handleCopy}>
                {copied ? "Kopyalandı" : "Kopyala"}
              </button>
            )}
            {onClear && currentLength > 0 && !rest.disabled && (
              <button type="button" className="ui-textarea-action" onClick={onClear}>
                Temizle
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
