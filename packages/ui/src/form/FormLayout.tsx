import type { FormEvent, ReactNode } from "react";

/* ===== Form Container ===== */
export interface FormProps {
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  className?: string;
}

export function Form({ onSubmit, children, className = "" }: FormProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit?.(event);
  }

  return (
    <form className={`ui-form ${className}`.trim()} onSubmit={handleSubmit} noValidate>
      {children}
    </form>
  );
}

/* ===== Form Row (Responsive 2 or 3 columns) ===== */
export interface FormRowProps {
  columns?: 2 | 3;
  children: ReactNode;
}

export function FormRow({ columns = 2, children }: FormRowProps) {
  return <div className={`ui-form-row ui-form-row-${columns}`}>{children}</div>;
}

/* ===== Form Field Wrapper ===== */
export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  children
}: FormFieldProps) {
  return (
    <div className={`ui-field ${error ? "has-error" : ""}`}>
      <label className="ui-field-label" htmlFor={htmlFor}>
        <span>{label}</span>
        {required && (
          <span className="ui-field-required" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children}

      {error ? (
        <span className="ui-field-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="ui-field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

/* ===== Grouped Settings List (macOS / Linear style divided rows) ===== */
export interface SettingsListProps {
  children: ReactNode;
  className?: string;
}

export function SettingsList({ children, className = "" }: SettingsListProps) {
  return <div className={`ui-settings-list ${className}`.trim()}>{children}</div>;
}

/* ===== Form Actions Bar ===== */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="ui-form-actions">{children}</div>;
}
