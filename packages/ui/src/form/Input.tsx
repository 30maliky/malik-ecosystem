import { useState, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { getPasswordStrength } from "./inputUtils.js";

/* ===== Text / Email / Number / Password Input ===== */
export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  ref?: Ref<HTMLInputElement>;
  size?: "sm" | "md";
  hasError?: boolean;
  leftAddon?: ReactNode;
  rightAddon?: ReactNode;
  /** Embedded trailing action (e.g. an inline button) rendered flush inside the right edge of the input. */
  rightAction?: ReactNode;
  /** Shows a live 4-bar password strength meter when type="password". */
  showStrength?: boolean;
}

export function Input({
  ref,
  type = "text",
  size = "md",
  hasError = false,
  leftAddon,
  rightAddon,
  rightAction,
  showStrength = false,
  className = "",
  value,
  ...rest
}: InputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword && showPassword ? "text" : type;
  const strength =
    isPassword && showStrength && typeof value === "string"
      ? getPasswordStrength(value)
      : null;

  return (
    <div className="ui-input-group">
      <div
        className={`ui-input-wrap ui-input-${size} ${hasError ? "has-error" : ""} ${rightAction ? "has-action" : ""} ${rest.disabled ? "is-disabled" : ""}`}
      >
        {leftAddon && <span className="ui-input-addon">{leftAddon}</span>}

        <input
          ref={ref}
          type={resolvedType}
          value={value}
          className={`ui-input ${className}`.trim()}
          spellCheck={false}
          {...rest}
        />

        {isPassword ? (
          <button
            type="button"
            className="ui-input-toggle"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
            tabIndex={-1}
          >
            {showPassword ? "Gizle" : "Göster"}
          </button>
        ) : (
          <>
            {rightAddon && <span className="ui-input-addon">{rightAddon}</span>}
            {rightAction && <span className="ui-input-action">{rightAction}</span>}
          </>
        )}
      </div>

      {strength && strength.score > 0 && (
        <div className="ui-strength">
          <div className="ui-strength-bars" aria-hidden="true">
            {[1, 2, 3, 4].map((bar) => (
              <span
                key={bar}
                className={`ui-strength-bar ${bar <= strength.score ? `is-${strength.level}` : ""}`}
              />
            ))}
          </div>
          <span className={`ui-strength-label is-${strength.level}`}>{strength.label}</span>
        </div>
      )}
    </div>
  );
}
