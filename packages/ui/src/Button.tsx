import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** Renders a dead-center square button with 0 horizontal padding for icon-only actions. */
  iconOnly?: boolean;
}

/**
 * Unified button primitive shared across forms, modals, and toolbars.
 */
export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  leftIcon,
  rightIcon,
  iconOnly = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const classes = [
    "ui-btn",
    `ui-btn-${variant === "primary" ? "accent" : variant}`,
    `ui-btn-${size}`,
    iconOnly ? "is-icon-only" : "",
    className
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest}>
      {loading ? <span className="ui-btn-spinner" aria-hidden="true" /> : leftIcon}
      {children != null && <span className="ui-btn-content">{children}</span>}
      {rightIcon}
    </button>
  );
}
