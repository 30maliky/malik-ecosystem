import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

export interface OtpInputProps {
  length?: number;
  value: string;
  alphanumeric?: boolean;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/**
 * Multi-box verification / license code input with full paste, backspace,
 * and left/right arrow keyboard navigation.
 */
export function OtpInput({
  length = 6,
  value,
  alphanumeric = false,
  hasError = false,
  disabled = false,
  onChange
}: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const chars = Array.from({ length }, (_, idx) => value[idx] ?? "");

  function sanitize(raw: string): string {
    const pattern = alphanumeric ? /[^a-zA-Z0-9]/g : /[^0-9]/g;
    return raw.replace(pattern, "").toUpperCase();
  }

  function updateAt(index: number, rawChar: string) {
    const clean = sanitize(rawChar);
    const next = [...chars];
    if (!clean) {
      next[index] = "";
      onChange(next.join(""));
      return;
    }

    // Handle typing or autofill of multiple characters
    for (let i = 0; i < clean.length && index + i < length; i += 1) {
      next[index + i] = clean[i]!;
    }
    onChange(next.join(""));

    const nextFocus = Math.min(length - 1, index + clean.length);
    refs.current[nextFocus]?.focus();
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      if (chars[index]) {
        updateAt(index, "");
      } else if (index > 0) {
        updateAt(index - 1, "");
        refs.current[index - 1]?.focus();
      }
      event.preventDefault();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      refs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < length - 1) {
      event.preventDefault();
      refs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = sanitize(event.clipboardData.getData("text")).slice(0, length);
    if (!pasted) return;
    onChange(pasted);
    refs.current[Math.min(length - 1, pasted.length)]?.focus();
  }

  return (
    <div className="ui-otp-group" role="group" aria-label="Doğrulama kodu">
      {chars.map((char, idx) => (
        <input
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type="text"
          inputMode={alphanumeric ? "text" : "numeric"}
          autoComplete="one-time-code"
          spellCheck={false}
          maxLength={length}
          disabled={disabled}
          value={char}
          aria-label={`Hane ${idx + 1}`}
          className={`ui-otp-box ${hasError ? "has-error" : ""} ${char ? "has-value" : ""}`}
          onChange={(e) => updateAt(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
        />
      ))}
    </div>
  );
}

/* ===== Masked Input (Phone / License Key / Custom Pattern) ===== */
export interface MaskedInputProps {
  id?: string;
  /** Pattern using '#' for digits and 'A' for alphanumeric uppercase. Example: "0 (5##) ### ## ##" or "GTU-AAAA-AAAA" */
  mask: string;
  value: string;
  placeholder?: string;
  hasError?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export function applyMask(raw: string, mask: string): string {
  const tokens = raw.replace(/[^a-zA-Z0-9]/g, "");
  let result = "";
  let tokenIdx = 0;

  for (let i = 0; i < mask.length && tokenIdx < tokens.length; i += 1) {
    const m = mask[i]!;
    if (m === "#") {
      while (tokenIdx < tokens.length && !/[0-9]/.test(tokens[tokenIdx]!)) {
        tokenIdx += 1;
      }
      if (tokenIdx < tokens.length) {
        result += tokens[tokenIdx]!;
        tokenIdx += 1;
      }
    } else if (m === "A") {
      while (tokenIdx < tokens.length && !/[a-zA-Z0-9]/.test(tokens[tokenIdx]!)) {
        tokenIdx += 1;
      }
      if (tokenIdx < tokens.length) {
        result += tokens[tokenIdx]!.toUpperCase();
        tokenIdx += 1;
      }
    } else {
      result += m;
      if (tokens[tokenIdx]?.toUpperCase() === m.toUpperCase()) {
        tokenIdx += 1;
      }
    }
  }

  return result;
}

export function MaskedInput({
  id,
  mask,
  value,
  placeholder,
  hasError = false,
  disabled = false,
  onChange
}: MaskedInputProps) {
  return (
    <div className={`ui-input-wrap ${hasError ? "has-error" : ""} ${disabled ? "is-disabled" : ""}`}>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder ?? mask}
        disabled={disabled}
        className="ui-input"
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(applyMask(e.target.value, mask))}
      />
    </div>
  );
}
