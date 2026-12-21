import {
  labelEquipment,
  labelTarget,
  type GymActiveSession,
  type GymExerciseRaw,
  type GymSetLog,
  type GymWorkoutExerciseLog,
  type GymWorkoutLog
} from "../../types";
import type { ExerciseHistoryBest } from "../../workoutStats";

export function capitalizeFirst(str: string): string {
  if (!str) return "";
  return str.charAt(0).toLocaleUpperCase("tr-TR") + str.slice(1);
}

export function normalizeSearch(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function cycleSetKind(kind?: GymSetLog["kind"]): GymSetLog["kind"] {
  if (!kind || kind === "normal") return "warmup";
  if (kind === "warmup") return "drop";
  return "normal";
}

export function setKindLabel(kind: GymSetLog["kind"] | undefined, index: number): string {
  if (kind === "warmup") return "I";
  if (kind === "drop") return "D";
  return String(index + 1);
}

export function setKindTooltip(kind?: GymSetLog["kind"]): string {
  if (kind === "warmup") return "Isınma seti (değiştirmek için tıkla)";
  if (kind === "drop") return "Drop set (değiştirmek için tıkla)";
  return "Normal set (Isınma / Drop için tıkla)";
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getTodayCompletedWorkouts(
  workouts: GymWorkoutLog[],
  todayIsoDate: string
): GymWorkoutLog[] {
  return workouts.filter((w) => {
    const ms = Date.parse(w.finishedAt);
    if (!Number.isFinite(ms)) return false;
    return getTodayIsoDate(new Date(ms)) === todayIsoDate;
  });
}

export function filterExercisesByQuery(
  allExercises: GymExerciseRaw[],
  query: string,
  limit = 36
): GymExerciseRaw[] {
  const q = normalizeSearch(query.trim());
  if (!q) return allExercises.slice(0, Math.min(30, limit));
  const out: GymExerciseRaw[] = [];
  for (const ex of allExercises) {
    const hay = normalizeSearch(
      `${ex.n} ${ex.en ?? ""} ${labelTarget(ex.tg)} ${labelEquipment(ex.eq)}`
    );
    if (hay.includes(q)) {
      out.push(ex);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function findSwapCandidates(
  allExercises: GymExerciseRaw[],
  currentEx: GymExerciseRaw | undefined,
  query: string,
  limit = 36
): GymExerciseRaw[] {
  const q = normalizeSearch(query.trim());
  const pool = currentEx
    ? allExercises.filter((e) => e.id !== currentEx.id && e.tg === currentEx.tg)
    : allExercises;

  if (!q) return pool.slice(0, limit);
  const out: GymExerciseRaw[] = [];
  for (const ex of pool) {
    const hay = normalizeSearch(`${ex.n} ${ex.en ?? ""} ${labelEquipment(ex.eq)}`);
    if (hay.includes(q)) {
      out.push(ex);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function createExerciseBlock(
  ex: GymExerciseRaw,
  prevBest: ExerciseHistoryBest | undefined,
  defaultRestSec: number,
  nowMs: number = Date.now()
): GymWorkoutExerciseLog {
  return {
    id: `wex-${nowMs}`,
    exerciseId: ex.id,
    restSec: defaultRestSec || 90,
    sets: [0, 1, 2].map((idx) => ({
      id: `set-${nowMs}-${idx}`,
      weight: prevBest ? prevBest.bestWeight : 0,
      reps: prevBest ? prevBest.bestReps : 10,
      kind: "normal",
      done: false
    }))
  };
}

export function buildFinishedWorkoutLog(params: {
  session: GymActiveSession;
  name: string;
  note: string;
  elapsedSec: number;
  stats: { completedSets: number; totalVolume: number; prCount: number };
  nowMs?: number;
}): GymWorkoutLog {
  const { session, name, note, elapsedSec, stats, nowMs = Date.now() } = params;
  const finishedAt = new Date(nowMs).toISOString();
  const completedExercises = session.exercises
    .map((ex) => ({
      ...ex,
      sets: ex.sets.filter((s) => s.done)
    }))
    .filter((ex) => ex.sets.length > 0);

  return {
    id: `wrk-${nowMs}`,
    routineId: session.routineId,
    name: name.trim() || session.name,
    startedAt: session.startedAt,
    finishedAt,
    durationSec: Math.max(1, elapsedSec),
    totalVolume: stats.totalVolume,
    totalSets: stats.completedSets,
    prCount: stats.prCount,
    exercises: completedExercises.length > 0 ? completedExercises : session.exercises,
    note: note.trim() || undefined
  };
}
