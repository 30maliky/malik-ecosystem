/**
 * Shared SM-2 Spaced Repetition engine used across Malik Ecosystem learning Hubs
 * (Farsça Stüdyosu and future study modules).
 */

export type Sm2Quality = 1 | 2 | 3 | 4;

export interface Sm2State {
  reps: number;
  intervalDays: number;
  ease: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt: number | null;
}

export interface Sm2Input {
  reps?: number;
  intervalDays?: number;
  ease?: number;
  lapses?: number;
  dueAt?: number;
  lastReviewedAt?: number | null;
}

const TEN_MINUTES_MS = 10 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const MAX_INTERVAL_DAYS = 3650;

export function createInitialSm2State(now: number = Date.now()): Sm2State {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  return {
    reps: 0,
    intervalDays: 0,
    ease: 2.5,
    lapses: 0,
    dueAt: safeNow,
    lastReviewedAt: null
  };
}

/**
 * Computes the next SM-2 state for a review rating:
 * - 1 = Again (reset reps, +1 lapse, re-queue in 10 minutes)
 * - 2 = Hard
 * - 3 = Good
 * - 4 = Easy
 */
export function computeNextSm2(
  existing: Sm2Input | undefined,
  quality: Sm2Quality,
  now: number = Date.now()
): Sm2State {
  const safeQuality: Sm2Quality =
    quality === 1 || quality === 2 || quality === 3 || quality === 4 ? quality : 3;
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const base = createInitialSm2State(safeNow);
  let reps =
    typeof existing?.reps === "number" && Number.isFinite(existing.reps) && existing.reps >= 0
      ? Math.floor(existing.reps)
      : base.reps;
  let intervalDays =
    typeof existing?.intervalDays === "number" &&
    Number.isFinite(existing.intervalDays) &&
    existing.intervalDays >= 0
      ? Math.min(MAX_INTERVAL_DAYS, existing.intervalDays)
      : base.intervalDays;
  let ease =
    typeof existing?.ease === "number" && Number.isFinite(existing.ease)
      ? Math.min(3.0, Math.max(1.3, existing.ease))
      : base.ease;
  const lapses =
    typeof existing?.lapses === "number" && Number.isFinite(existing.lapses) && existing.lapses >= 0
      ? Math.floor(existing.lapses)
      : base.lapses;

  if (safeQuality === 1) {
    ease = Math.max(1.3, ease - 0.2);
    return {
      reps: 0,
      intervalDays: 0,
      ease: Number(ease.toFixed(2)),
      lapses: lapses + 1,
      dueAt: safeNow + TEN_MINUTES_MS,
      lastReviewedAt: safeNow
    };
  }

  if (reps === 0) {
    intervalDays = safeQuality === 2 ? 0.5 : safeQuality === 3 ? 1 : 3;
  } else if (reps === 1) {
    intervalDays = safeQuality === 2 ? 2 : safeQuality === 3 ? 4 : 6;
  } else {
    const mult = safeQuality === 2 ? 1.2 : safeQuality === 3 ? ease : ease * 1.3;
    intervalDays = Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(intervalDays * mult)));
  }

  reps += 1;
  if (safeQuality === 2) ease = Math.max(1.3, ease - 0.15);
  if (safeQuality === 4) ease = Math.min(3.0, ease + 0.15);

  return {
    reps,
    intervalDays: Number(intervalDays.toFixed(2)),
    ease: Number(ease.toFixed(2)),
    lapses,
    dueAt: safeNow + Math.round(intervalDays * ONE_DAY_MS),
    lastReviewedAt: safeNow
  };
}

export function isSm2Due(record: Pick<Sm2State, "dueAt"> | undefined, now: number = Date.now()): boolean {
  if (!record || !Number.isFinite(record.dueAt)) return true;
  const safeNow = Number.isFinite(now) ? now : Date.now();
  return record.dueAt <= safeNow;
}

export function formatSm2Interval(intervalDays: number): string {
  if (!Number.isFinite(intervalDays) || intervalDays <= 0) return "10 dk";
  if (intervalDays < 1) {
    const hours = Math.max(1, Math.round(intervalDays * 24));
    return hours >= 24 ? "1 gün" : `${hours} saat`;
  }
  const days = Math.round(intervalDays);
  if (days < 30) return `${days} gün`;
  const months = intervalDays / 30;
  return `${months.toFixed(1).replace(/\.0$/, "")} ay`;
}
