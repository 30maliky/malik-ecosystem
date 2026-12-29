import { createInitialSm2State, type Sm2State } from "./sm2.js";

/**
 * Lightweight, zero-dependency runtime validation & schemaVersion migration engine
 * shared across all Malik Ecosystem hubs (IndexedDB, SQLite, Firestore).
 */

export type PlainObject = Record<string, unknown>;

export function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asSafeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asSafeBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function asSafeNumber(
  value: unknown,
  fallback: number,
  options?: { min?: number; max?: number; integer?: boolean }
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  let num = options?.integer ? Math.floor(value) : value;
  if (typeof options?.min === "number") num = Math.max(options.min, num);
  if (typeof options?.max === "number") num = Math.min(options.max, num);
  return num;
}

export function asSafeArray<T>(value: unknown, guard?: (item: unknown) => item is T): T[] {
  if (!Array.isArray(value)) return [];
  if (!guard) return value as T[];
  return value.filter(guard);
}

export function sanitizeSm2State(raw: unknown, now: number = Date.now()): Sm2State {
  const base = createInitialSm2State(now);
  if (!isPlainObject(raw)) return base;
  const rawDueAt =
    typeof raw.dueAt === "number" && Number.isFinite(raw.dueAt) && raw.dueAt > 0
      ? raw.dueAt
      : base.dueAt;
  return {
    reps: asSafeNumber(raw.reps, base.reps, { min: 0, integer: true }),
    intervalDays: asSafeNumber(raw.intervalDays, base.intervalDays, { min: 0, max: 3650 }),
    ease: asSafeNumber(raw.ease, base.ease, { min: 1.3, max: 3.0 }),
    lapses: asSafeNumber(raw.lapses, base.lapses, { min: 0, integer: true }),
    dueAt: rawDueAt,
    lastReviewedAt:
      typeof raw.lastReviewedAt === "number" &&
      Number.isFinite(raw.lastReviewedAt) &&
      raw.lastReviewedAt >= 0
        ? raw.lastReviewedAt
        : null
  };
}

export interface VersionedSchemaConfig<T extends { schemaVersion?: number }> {
  currentVersion: number;
  /** Optional version key fallback for legacy payloads (e.g. "version") */
  legacyVersionKey?: string;
  /** Transforms an unknown/older payload into the current validated shape */
  parse: (raw: PlainObject, sourceVersion: number) => T;
  /** Safe default returned when payload is null, non-object, or unrecoverable */
  fallback: () => T;
}

export interface VersionedSchema<T extends { schemaVersion?: number }> {
  readonly currentVersion: number;
  decode: (raw: unknown) => T;
}

export function defineVersionedSchema<T extends { schemaVersion?: number }>(
  config: VersionedSchemaConfig<T>
): VersionedSchema<T> {
  return {
    currentVersion: config.currentVersion,
    decode(raw: unknown): T {
      if (!isPlainObject(raw)) {
        return { ...config.fallback(), schemaVersion: config.currentVersion };
      }

      const rawVer =
        typeof raw.schemaVersion === "number" && Number.isFinite(raw.schemaVersion)
          ? raw.schemaVersion
          : config.legacyVersionKey &&
              typeof raw[config.legacyVersionKey] === "number" &&
              Number.isFinite(raw[config.legacyVersionKey] as number)
            ? (raw[config.legacyVersionKey] as number)
            : 0;

      try {
        const parsed = config.parse(raw, rawVer);
        return { ...parsed, schemaVersion: config.currentVersion };
      } catch {
        return { ...config.fallback(), schemaVersion: config.currentVersion };
      }
    }
  };
}
