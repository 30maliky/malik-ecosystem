/**
 * Shared SM-2 Spaced Repetition engine used across Malik Ecosystem learning Hubs
 * (Farsça Stüdyosu, Fizik Stüdyosu, and future study modules).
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

export function createInitialSm2State(now: number = Date.now()): Sm2State {
  return {
    reps: 0,
    intervalDays: 0,
    ease: 2.5,
    lapses: 0,
    dueAt: now,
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
  const base = createInitialSm2State(now);
  let reps = existing?.reps ?? base.reps;
  let intervalDays = existing?.intervalDays ?? base.intervalDays;
  let ease = existing?.ease ?? base.ease;
  let lapses = existing?.lapses ?? base.lapses;

  if (quality === 1) {
    ease = Math.max(1.3, ease - 0.2);
    return {
      reps: 0,
      intervalDays: 0,
      ease: Number(ease.toFixed(2)),
      lapses: lapses + 1,
      dueAt: now + TEN_MINUTES_MS,
      lastReviewedAt: now
    };
  }

  if (reps === 0) {
    intervalDays = quality === 2 ? 0.5 : quality === 3 ? 1 : 3;
  } else if (reps === 1) {
    intervalDays = quality === 2 ? 2 : quality === 3 ? 4 : 6;
  } else {
    const mult = quality === 2 ? 1.2 : quality === 3 ? ease : ease * 1.3;
    intervalDays = Math.max(1, Math.round(intervalDays * mult));
  }

  reps += 1;
  if (quality === 2) ease = Math.max(1.3, ease - 0.15);
  if (quality === 4) ease = Math.min(3.0, ease + 0.15);

  return {
    reps,
    intervalDays: Number(intervalDays.toFixed(2)),
    ease: Number(ease.toFixed(2)),
    lapses,
    dueAt: now + Math.round(intervalDays * ONE_DAY_MS),
    lastReviewedAt: now
  };
}

export function isSm2Due(record: Pick<Sm2State, "dueAt"> | undefined, now: number = Date.now()): boolean {
  if (!record) return true;
  return record.dueAt <= now;
}

export function formatSm2Interval(intervalDays: number): string {
  if (intervalDays <= 0) return "10 dk";
  if (intervalDays < 1) return `${Math.round(intervalDays * 24)} saat`;
  if (intervalDays < 30) return `${Math.round(intervalDays)} gün`;
  const months = intervalDays / 30;
  return `${months.toFixed(1).replace(/\.0$/, "")} ay`;
}
