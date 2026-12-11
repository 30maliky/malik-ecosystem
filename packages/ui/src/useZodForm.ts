import { useCallback, useMemo, useState } from "react";
import type { ZodTypeAny } from "zod";

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export interface UseZodFormResult<T extends Record<string, unknown>> {
  values: T;
  errors: FieldErrors<T>;
  touched: Partial<Record<keyof T, boolean>>;
  isDirty: boolean;
  setField: <K extends keyof T>(key: K, value: T[K]) => void;
  touchField: <K extends keyof T>(key: K) => void;
  validate: () => { ok: true; data: T } | { ok: false; errors: FieldErrors<T> };
  reset: (nextValues?: T) => void;
}

function areFieldValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => Object.is(item, b[idx]));
  }
  return false;
}

/**
 * Lightweight, strictly-typed form state manager backed by any Zod schema.
 * Eliminates ad-hoc manual if/else validation across pages and modules.
 */
export function useZodForm<T extends Record<string, unknown>>(
  schema: ZodTypeAny,
  initialValues: T
): UseZodFormResult<T> {
  const [baseline, setBaseline] = useState<T>(initialValues);
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<FieldErrors<T>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof T, boolean>>>({});

  const isDirty = useMemo(() => {
    for (const key of Object.keys(baseline) as (keyof T)[]) {
      if (!areFieldValuesEqual(values[key], baseline[key])) return true;
    }
    return false;
  }, [values, baseline]);

  const setField = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }, []);

  const touchField = useCallback(<K extends keyof T>(key: K) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
  }, []);

  const validate = useCallback((): { ok: true; data: T } | { ok: false; errors: FieldErrors<T> } => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      setErrors({});
      const merged =
        parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
          ? ({ ...values, ...(parsed.data as Record<string, unknown>) } as T)
          : (parsed.data as T);
      return { ok: true, data: merged };
    }

    const nextErrors: FieldErrors<T> = {};
    for (const issue of parsed.error.issues) {
      const fieldKey = issue.path[0] as keyof T | undefined;
      if (fieldKey && !nextErrors[fieldKey]) {
        nextErrors[fieldKey] = issue.message;
      }
    }
    setErrors(nextErrors);
    return { ok: false, errors: nextErrors };
  }, [schema, values]);

  const reset = useCallback(
    (nextValues?: T) => {
      const target = nextValues ?? baseline;
      setBaseline(target);
      setValues(target);
      setErrors({});
      setTouched({});
    },
    [baseline]
  );

  return {
    values,
    errors,
    touched,
    isDirty,
    setField,
    touchField,
    validate,
    reset
  };
}
