import type { GymActiveSession, GymSetLog, GymWorkoutLog } from "./types";

/** Epley estimated 1RM formula. Returns 0 for invalid or bodyweight-only sets. */
export function estimateOneRepMax(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + Math.min(reps, 30) / 30) * 10) / 10;
}

export interface ExerciseHistoryBest {
  best1RM: number;
  bestWeight: number;
  bestReps: number;
  lastDate: string;
}

/** Builds a lookup map of historical best 1RM per exerciseId across past workouts. */
export function buildExerciseBestMap(workouts: GymWorkoutLog[]): Map<string, ExerciseHistoryBest> {
  const map = new Map<string, ExerciseHistoryBest>();
  for (const w of workouts) {
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        if (!s.done || s.kind === "warmup") continue;
        if (s.weight <= 0 || s.reps <= 0) continue;
        const orm = estimateOneRepMax(s.weight, s.reps);
        const cur = map.get(ex.exerciseId);
        if (!cur || orm > cur.best1RM) {
          map.set(ex.exerciseId, {
            best1RM: orm,
            bestWeight: s.weight,
            bestReps: s.reps,
            lastDate: w.finishedAt
          });
        }
      }
    }
  }
  return map;
}

export function isSetPR(
  set: GymSetLog,
  exerciseId: string,
  bestMap: Map<string, ExerciseHistoryBest>
): boolean {
  if (!set.done || set.kind === "warmup" || set.weight <= 0 || set.reps <= 0) return false;
  const prev = bestMap.get(exerciseId);
  if (!prev) return false; // Need at least 1 prior logged session to call it a new PR
  const current = estimateOneRepMax(set.weight, set.reps);
  return current > prev.best1RM;
}

export function computeSessionStats(
  session: GymActiveSession,
  bestMap: Map<string, ExerciseHistoryBest>
): {
  completedSets: number;
  totalSets: number;
  totalVolume: number;
  prCount: number;
} {
  let completedSets = 0;
  let totalSets = 0;
  let totalVolume = 0;
  const prExercises = new Set<string>();

  for (const ex of session.exercises) {
    for (const s of ex.sets) {
      if (s.kind === "warmup") continue;
      totalSets += 1;
      if (s.done) {
        completedSets += 1;
        if (s.weight > 0 && s.reps > 0) {
          totalVolume += s.weight * s.reps;
        }
        if (isSetPR(s, ex.exerciseId, bestMap)) {
          prExercises.add(ex.exerciseId);
        }
      }
    }
  }

  return {
    completedSets,
    totalSets,
    totalVolume: Math.round(totalVolume),
    prCount: prExercises.size
  };
}

export function formatDurationClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatVolume(volume: number, unit: "kg" | "lb" = "kg"): string {
  return `${Math.round(volume).toLocaleString("tr-TR")} ${unit}`;
}

/** Subtle offline Web Audio chime + mobile vibration when rest timer finishes. */
export function playRestCompleteFeedback(opts?: { sound?: boolean; vibrate?: boolean }): void {
  const doVibrate = opts?.vibrate !== false;
  const doSound = opts?.sound !== false;
  if (doVibrate) {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate([120, 70, 120]);
      }
    } catch {
      // ignore
    }
  }
  if (!doSound) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880]; // D5 -> A5 clean interval
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 800);
  } catch {
    // ignore autoplay restriction
  }
}
