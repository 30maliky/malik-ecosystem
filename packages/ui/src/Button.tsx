import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "soft" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** Optional compact keyboard shortcut keycap displayed on the right side of the button. */
  shortcut?: string;
  /** Stretches the button cleanly to 100% of its container width. */
  fullWidth?: boolean;
  /** Uses full pill rounding (border-radius: 999px). */
  pill?: boolean;
  /** Renders a dead-center square button with 0 horizontal padding for icon-only actions. */
  iconOnly?: boolean;
}

/**
 * Unified, zero-shadow architectural Button primitive shared across forms, modals, and toolbars.
 */
export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  leftIcon,
  rightIcon,
  shortcut,
  fullWidth = false,
  pill = false,
  iconOnly = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const hasLeftVisual = Boolean(leftIcon) && !iconOnly;
  const hasRightVisual = Boolean(rightIcon || shortcut) && !iconOnly;

  const classes = [
    "ui-btn",
    `ui-btn-${variant === "primary" ? "accent" : variant}`,
    `ui-btn-${size}`,
    iconOnly ? "is-icon-only" : "",
    fullWidth ? "is-full-width" : "",
    pill ? "is-pill" : "",
    loading ? "is-loading" : "",
    hasLeftVisual ? "has-left-icon" : "",
    hasRightVisual ? "has-right-icon" : "",
    className
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <span className="ui-btn-body">
        {leftIcon && (
          <span className="ui-btn-icon" aria-hidden="true">
            {leftIcon}
          </span>
        )}
        {children != null && <span className="ui-btn-content">{children}</span>}
        {rightIcon && (
          <span className="ui-btn-icon" aria-hidden="true">
            {rightIcon}
          </span>
        )}
        {!iconOnly && shortcut && (
          <kbd className="ui-btn-kbd" aria-hidden="true">
            {shortcut}
          </kbd>
        )}
      </span>
      {loading && (
        <span className="ui-btn-loader" aria-hidden="true">
          <span className="ui-btn-spinner" />
        </span>
      )}
    </button>
  );
}
