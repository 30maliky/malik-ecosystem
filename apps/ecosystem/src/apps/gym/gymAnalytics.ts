import { findExerciseInCatalogue } from "./catalogue";
import {
  BODY_MUSCLE_LABELS,
  TARGET_TO_BODY_SLUG,
  type BodyMuscleSlug
} from "./components/MuscleBodyMap";
import type { GymBodyEntry, GymExerciseRaw, GymWorkoutLog } from "./types";
import { estimateOneRepMax } from "./workoutStats";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export const MUSCLE_TARGET_ORDER: BodyMuscleSlug[] = [
  "chest",
  "upper-back",
  "deltoids",
  "triceps",
  "biceps",
  "quadriceps",
  "hamstring",
  "gluteal",
  "abs",
  "calves",
  "lower-back",
  "trapezius",
  "forearm"
];

/** Optimal weekly working set landmarks [min, max] per anatomical muscle group */
export const MUSCLE_WEEKLY_TARGETS: Record<BodyMuscleSlug, [number, number]> = {
  chest: [10, 20],
  "upper-back": [12, 22],
  deltoids: [10, 20],
  triceps: [6, 16],
  biceps: [8, 18],
  quadriceps: [8, 18],
  hamstring: [6, 16],
  gluteal: [4, 16],
  abs: [6, 16],
  calves: [8, 16],
  "lower-back": [4, 12],
  trapezius: [4, 14],
  forearm: [4, 12],
  obliques: [4, 12],
  adductors: [4, 12],
  serratus: [2, 8],
  "hip-flexors": [2, 8],
  tibialis: [2, 8]
};

export function startOfWeekMondayMs(refDate: Date = new Date()): number {
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.getTime();
}

export function toIsoDay(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatWeekLabel(weekStartMs: number): string {
  const d = new Date(weekStartMs);
  return `${d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" })} haftası`;
}

export interface MuscleWeeklyRow {
  slug: BodyMuscleSlug;
  label: string;
  sets: number;
  lo: number;
  hi: number;
  status: "below" | "in" | "above";
  level: number; // 0..4 for heatmap
}

/** Computes effective working sets per muscle for a given week (1.0 primary, 0.4 secondary). */
export function computeWeeklyMuscleSets(
  workouts: GymWorkoutLog[],
  customExercises: GymExerciseRaw[],
  weekStartMs: number
): { rows: MuscleWeeklyRow[]; levels: Partial<Record<BodyMuscleSlug, number>> } {
  const weekEndMs = weekStartMs + 7 * DAY_MS;
  const load: Partial<Record<BodyMuscleSlug, number>> = {};

  for (const w of workouts) {
    const ms = Date.parse(w.finishedAt);
    if (!Number.isFinite(ms) || ms < weekStartMs || ms >= weekEndMs) continue;
    for (const wex of w.exercises) {
      const workingSets = wex.sets.filter((s) => s.done && s.kind !== "warmup").length;
      if (workingSets === 0) continue;
      const ex = findExerciseInCatalogue(wex.exerciseId, customExercises);
      if (!ex) continue;
      const primarySlug = TARGET_TO_BODY_SLUG[ex.tg];
      if (primarySlug) {
        load[primarySlug] = (load[primarySlug] ?? 0) + workingSets;
      }
      if (ex.sm) {
        const seenSecondary = new Set<BodyMuscleSlug>();
        if (primarySlug) seenSecondary.add(primarySlug);
        for (const sec of ex.sm) {
          const secSlug = TARGET_TO_BODY_SLUG[sec];
          if (secSlug && !seenSecondary.has(secSlug)) {
            seenSecondary.add(secSlug);
            load[secSlug] = (load[secSlug] ?? 0) + workingSets * 0.4;
          }
        }
      }
    }
  }

  const levels: Partial<Record<BodyMuscleSlug, number>> = {};
  const rows: MuscleWeeklyRow[] = MUSCLE_TARGET_ORDER.map((slug) => {
    const [lo, hi] = MUSCLE_WEEKLY_TARGETS[slug];
    const sets = Math.round((load[slug] ?? 0) * 10) / 10;
    const status: "below" | "in" | "above" =
      sets < lo - 0.01 ? "below" : sets > hi + 0.01 ? "above" : "in";
    const ratio = hi > 0 ? sets / hi : 0;
    const level =
      sets <= 0 ? 0 : ratio < 0.35 ? 1 : ratio < 0.7 ? 2 : ratio < 1.0 ? 3 : 4;
    levels[slug] = level;
    return {
      slug,
      label: BODY_MUSCLE_LABELS[slug],
      sets,
      lo,
      hi,
      status,
      level
    };
  });

  return { rows, levels };
}

export interface MuscleFatigueRow {
  slug: BodyMuscleSlug;
  label: string;
  fatiguePct: number; // 0 = fresh, 100 = exhausted
  recoveryPct: number; // 100 = fresh
  hoursSince: number | null;
  statusLabel: string;
  level: number;
}

/** Real-time muscle recovery & fatigue based on working sets in the last 96 hours. */
export function computeMuscleFatigue(
  workouts: GymWorkoutLog[],
  customExercises: GymExerciseRaw[],
  nowMs: number = Date.now()
): { rows: MuscleFatigueRow[]; levels: Partial<Record<BodyMuscleSlug, number>> } {
  const fatigueScore: Partial<Record<BodyMuscleSlug, number>> = {};
  const lastWorkedMs: Partial<Record<BodyMuscleSlug, number>> = {};

  for (const w of workouts) {
    const ms = Date.parse(w.finishedAt);
    if (!Number.isFinite(ms)) continue;
    const hoursAgo = (nowMs - ms) / HOUR_MS;
    if (hoursAgo < 0 || hoursAgo > 96) continue;
    const decay = Math.exp(-hoursAgo / 36); // ~36h half-life

    for (const wex of w.exercises) {
      const workingSets = wex.sets.filter((s) => s.done && s.kind !== "warmup").length;
      if (workingSets === 0) continue;
      const ex = findExerciseInCatalogue(wex.exerciseId, customExercises);
      if (!ex) continue;
      const primary = TARGET_TO_BODY_SLUG[ex.tg];
      if (primary) {
        fatigueScore[primary] = (fatigueScore[primary] ?? 0) + workingSets * 12 * decay;
        lastWorkedMs[primary] = Math.max(lastWorkedMs[primary] ?? 0, ms);
      }
      if (ex.sm) {
        for (const sec of ex.sm) {
          const sSlug = TARGET_TO_BODY_SLUG[sec];
          if (sSlug && sSlug !== primary) {
            fatigueScore[sSlug] = (fatigueScore[sSlug] ?? 0) + workingSets * 5 * decay;
            lastWorkedMs[sSlug] = Math.max(lastWorkedMs[sSlug] ?? 0, ms);
          }
        }
      }
    }
  }

  const levels: Partial<Record<BodyMuscleSlug, number>> = {};
  const rows: MuscleFatigueRow[] = MUSCLE_TARGET_ORDER.map((slug) => {
    const raw = Math.min(100, Math.round(fatigueScore[slug] ?? 0));
    const recoveryPct = Math.max(0, 100 - raw);
    const lastMs = lastWorkedMs[slug];
    const hoursSince = lastMs ? Math.max(1, Math.round((nowMs - lastMs) / HOUR_MS)) : null;
    const statusLabel =
      raw >= 65 ? "Yorgun" : raw >= 30 ? "Toparlanıyor" : raw > 0 ? "Hazır" : "Dinlenmiş";
    const level = raw === 0 ? 0 : raw < 25 ? 1 : raw < 50 ? 2 : raw < 75 ? 3 : 4;
    levels[slug] = level;
    return {
      slug,
      label: BODY_MUSCLE_LABELS[slug],
      fatiguePct: raw,
      recoveryPct,
      hoursSince,
      statusLabel,
      level
    };
  });

  return { rows, levels };
}

export interface MuscleStrengthRow {
  slug: BodyMuscleSlug;
  label: string;
  best1RM: number;
  bestExerciseName: string | null;
  level: number;
}

/** Highest estimated 1RM per anatomical muscle group across all workouts. */
export function computeMuscleStrength(
  workouts: GymWorkoutLog[],
  customExercises: GymExerciseRaw[]
): { rows: MuscleStrengthRow[]; levels: Partial<Record<BodyMuscleSlug, number>> } {
  const best: Partial<Record<BodyMuscleSlug, { orm: number; exName: string }>> = {};

  for (const w of workouts) {
    for (const wex of w.exercises) {
      const ex = findExerciseInCatalogue(wex.exerciseId, customExercises);
      if (!ex) continue;
      const slug = TARGET_TO_BODY_SLUG[ex.tg];
      if (!slug) continue;
      for (const s of wex.sets) {
        if (!s.done || s.kind === "warmup" || s.weight <= 0 || s.reps <= 0) continue;
        const orm = estimateOneRepMax(s.weight, s.reps);
        const cur = best[slug];
        if (!cur || orm > cur.orm) {
          best[slug] = { orm, exName: ex.n };
        }
      }
    }
  }

  const maxOrm = Math.max(1, ...Object.values(best).map((v) => v?.orm ?? 0));
  const levels: Partial<Record<BodyMuscleSlug, number>> = {};

  const rows: MuscleStrengthRow[] = MUSCLE_TARGET_ORDER.map((slug) => {
    const entry = best[slug];
    const orm = entry?.orm ?? 0;
    const ratio = orm / maxOrm;
    const level =
      orm <= 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.5 ? 2 : ratio < 0.8 ? 3 : 4;
    levels[slug] = level;
    return {
      slug,
      label: BODY_MUSCLE_LABELS[slug],
      best1RM: orm,
      bestExerciseName: entry?.exName ?? null,
      level
    };
  });

  return { rows, levels };
}

export interface HeatmapDay {
  iso: string;
  durationMin: number;
  volume: number;
  workouts: number;
  isToday: boolean;
  isFuture: boolean;
  level: number;
}

export interface YearHeatmapData {
  weeks: HeatmapDay[][]; // 52 columns × 7 rows (Mon..Sun)
  monthLabels: { weekIndex: number; label: string }[];
  totalWorkouts: number;
  totalDurationMin: number;
  totalVolume: number;
  weekStreak: number;
}

const SHORT_MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** Builds a 52-week GitHub-style activity heatmap by duration or volume. */
export function buildYearHeatmap(
  workouts: GymWorkoutLog[],
  metric: "duration" | "volume",
  numWeeks = 52
): YearHeatmapData {
  const today = new Date();
  const todayIso = toIsoDay(today.getTime());
  const currentMondayMs = startOfWeekMondayMs(today);
  const firstMondayMs = currentMondayMs - (numWeeks - 1) * 7 * DAY_MS;

  const byDay = new Map<string, { durationMin: number; volume: number; workouts: number }>();
  let totalWorkouts = 0;
  let totalDurationMin = 0;
  let totalVolume = 0;

  for (const w of workouts) {
    const ms = Date.parse(w.finishedAt);
    if (!Number.isFinite(ms)) continue;
    totalWorkouts += 1;
    const durMin = Math.max(1, Math.round((w.durationSec || 0) / 60));
    totalDurationMin += durMin;
    totalVolume += w.totalVolume || 0;

    const iso = toIsoDay(ms);
    const cur = byDay.get(iso) ?? { durationMin: 0, volume: 0, workouts: 0 };
    cur.durationMin += durMin;
    cur.volume += w.totalVolume || 0;
    cur.workouts += 1;
    byDay.set(iso, cur);
  }

  // Max value in window for 1..4 normalization
  const activeVals: number[] = [];
  for (let wIdx = 0; wIdx < numWeeks; wIdx++) {
    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const iso = toIsoDay(firstMondayMs + (wIdx * 7 + dIdx) * DAY_MS);
      const entry = byDay.get(iso);
      if (entry && entry.workouts > 0) {
        activeVals.push(metric === "duration" ? entry.durationMin : entry.volume);
      }
    }
  }
  const maxVal = Math.max(1, ...activeVals);

  const weeks: HeatmapDay[][] = [];
  const monthLabels: { weekIndex: number; label: string }[] = [];
  let lastMonth = -1;

  for (let wIdx = 0; wIdx < numWeeks; wIdx++) {
    const weekStart = firstMondayMs + wIdx * 7 * DAY_MS;
    const m = new Date(weekStart).getMonth();
    if (m !== lastMonth) {
      lastMonth = m;
      monthLabels.push({ weekIndex: wIdx, label: SHORT_MONTHS[m] ?? "" });
    }
    const col: HeatmapDay[] = [];
    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const dayMs = weekStart + dIdx * DAY_MS;
      const iso = toIsoDay(dayMs);
      const entry = byDay.get(iso);
      const raw = entry ? (metric === "duration" ? entry.durationMin : entry.volume) : 0;
      const level =
        !entry || entry.workouts === 0
          ? 0
          : raw / maxVal < 0.25
            ? 1
            : raw / maxVal < 0.55
              ? 2
              : raw / maxVal < 0.82
                ? 3
                : 4;
      col.push({
        iso,
        durationMin: entry?.durationMin ?? 0,
        volume: entry?.volume ?? 0,
        workouts: entry?.workouts ?? 0,
        isToday: iso === todayIso,
        isFuture: iso > todayIso,
        level
      });
    }
    weeks.push(col);
  }

  // Active consecutive week streak (ending this week or last week)
  let weekStreak = 0;
  for (let wIdx = numWeeks - 1; wIdx >= 0; wIdx--) {
    const hasAny = weeks[wIdx]?.some((d) => d.workouts > 0);
    if (hasAny) {
      weekStreak += 1;
    } else if (wIdx < numWeeks - 1) {
      break;
    }
  }

  return {
    weeks,
    monthLabels,
    totalWorkouts,
    totalDurationMin,
    totalVolume,
    weekStreak
  };
}

export interface ExerciseProgressPoint {
  date: string;
  label: string;
  orm: number;
  maxWeight: number;
  volume: number;
  bestSet: string;
}

export function getExerciseProgression(
  workouts: GymWorkoutLog[],
  exerciseId: string
): ExerciseProgressPoint[] {
  const pts: ExerciseProgressPoint[] = [];
  const chronological = [...workouts].sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));

  for (const w of chronological) {
    const match = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (!match) continue;
    let bestOrm = 0;
    let maxW = 0;
    let vol = 0;
    let bestSet = "";

    for (const s of match.sets) {
      if (!s.done || s.kind === "warmup") continue;
      if (s.weight > 0 && s.reps > 0) {
        vol += s.weight * s.reps;
        if (s.weight > maxW) maxW = s.weight;
        const orm = estimateOneRepMax(s.weight, s.reps);
        if (orm > bestOrm) {
          bestOrm = orm;
          bestSet = `${s.weight} × ${s.reps}`;
        }
      }
    }
    if (bestOrm > 0) {
      const ms = Date.parse(w.finishedAt);
      const label = Number.isFinite(ms)
        ? new Date(ms).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })
        : w.finishedAt.slice(0, 10);
      pts.push({
        date: w.finishedAt,
        label,
        orm: bestOrm,
        maxWeight: maxW,
        volume: Math.round(vol),
        bestSet
      });
    }
  }
  return pts;
}

export interface WeeklyWeightSummary {
  weekStartIso: string;
  label: string;
  avg: number;
  count: number;
  delta: number | null;
}

export interface BodyMetricsAnalysis {
  latest: GymBodyEntry | null;
  minWeight: number;
  maxWeight: number;
  /** Least-squares weekly rate over the last 21 days (null if insufficient data) */
  weeklyRate: number | null;
  weeklyRatePct: number | null;
  bmi: number | null;
  bmiCategory: string | null;
  leanMassKg: number | null;
  fatMassKg: number | null;
  targetProgressPct: number | null;
  etaWeeks: number | null;
  /** Chronological points with 7-day moving average */
  trendPoints: { date: string; weight: number; trend: number }[];
  weeklyMeans: WeeklyWeightSummary[];
}

export function analyzeBodyMetrics(
  entries: GymBodyEntry[],
  heightCm?: number,
  targetWeightKg?: number
): BodyMetricsAnalysis {
  const valid = [...entries]
    .filter((e) => Number.isFinite(e.weightKg) && e.weightKg > 0 && e.date)
    .sort((a, b) => a.date.localeCompare(b.date)); // oldest -> newest

  const latest = valid[valid.length - 1] ?? null;
  if (!latest) {
    return {
      latest: null,
      minWeight: 0,
      maxWeight: 0,
      weeklyRate: null,
      weeklyRatePct: null,
      bmi: null,
      bmiCategory: null,
      leanMassKg: null,
      fatMassKg: null,
      targetProgressPct: null,
      etaWeeks: null,
      trendPoints: [],
      weeklyMeans: []
    };
  }

  const weights = valid.map((e) => e.weightKg);
  const minWeight = Math.min(...weights);
  const maxWeight = Math.max(...weights);

  // 7-day moving average (by calendar window)
  const trendPoints = valid.map((e) => {
    const t = Date.parse(`${e.date}T12:00:00`);
    const windowPts = valid.filter((o) => {
      const ot = Date.parse(`${o.date}T12:00:00`);
      return ot <= t && t - ot <= 6 * DAY_MS;
    });
    const avg =
      windowPts.reduce((sum, o) => sum + o.weightKg, 0) / Math.max(1, windowPts.length);
    return {
      date: e.date,
      weight: e.weightKg,
      trend: Math.round(avg * 10) / 10
    };
  });

  // Least-squares weekly rate over last 21 days (needs >= 3 weigh-ins spanning >= 5 days)
  const nowMs = Date.parse(`${latest.date}T12:00:00`);
  const recentPts = valid
    .map((e) => ({ x: Date.parse(`${e.date}T12:00:00`) / DAY_MS, y: e.weightKg }))
    .filter((p) => Number.isFinite(p.x) && nowMs / DAY_MS - p.x <= 21);

  let weeklyRate: number | null = null;
  let weeklyRatePct: number | null = null;
  if (recentPts.length >= 3) {
    const span =
      Math.max(...recentPts.map((p) => p.x)) - Math.min(...recentPts.map((p) => p.x));
    if (span >= 4) {
      const n = recentPts.length;
      const mx = recentPts.reduce((s, p) => s + p.x, 0) / n;
      const my = recentPts.reduce((s, p) => s + p.y, 0) / n;
      let num = 0;
      let den = 0;
      for (const p of recentPts) {
        num += (p.x - mx) * (p.y - my);
        den += (p.x - mx) ** 2;
      }
      if (den > 0) {
        const slopePerDay = num / den;
        weeklyRate = Math.round(slopePerDay * 7 * 100) / 100;
        weeklyRatePct = my > 0 ? Math.round((weeklyRate / my) * 1000) / 10 : null;
      }
    }
  }

  // BMI
  let bmi: number | null = null;
  let bmiCategory: string | null = null;
  if (heightCm && heightCm >= 100 && heightCm <= 250) {
    const hM = heightCm / 100;
    bmi = Math.round((latest.weightKg / (hM * hM)) * 10) / 10;
    bmiCategory =
      bmi < 18.5
        ? "Zayıf"
        : bmi < 25
          ? "Normal"
          : bmi < 30
            ? "Fazla Kilolu"
            : "Yüksek";
  }

  // Lean body mass & fat mass (using latest entry with bodyFatPct)
  const latestFatEntry = [...valid].reverse().find((e) => e.bodyFatPct && e.bodyFatPct > 0);
  let leanMassKg: number | null = null;
  let fatMassKg: number | null = null;
  if (latestFatEntry?.bodyFatPct) {
    fatMassKg = Math.round(latest.weightKg * (latestFatEntry.bodyFatPct / 100) * 10) / 10;
    leanMassKg = Math.round((latest.weightKg - fatMassKg) * 10) / 10;
  }

  // Target progress & ETA
  let targetProgressPct: number | null = null;
  let etaWeeks: number | null = null;
  if (targetWeightKg && targetWeightKg > 20) {
    const startW = valid[0]?.weightKg ?? latest.weightKg;
    const totalDiff = targetWeightKg - startW;
    if (Math.abs(totalDiff) >= 0.2) {
      const doneDiff = latest.weightKg - startW;
      targetProgressPct = Math.max(0, Math.min(100, Math.round((doneDiff / totalDiff) * 100)));
    } else if (Math.abs(latest.weightKg - targetWeightKg) <= 0.3) {
      targetProgressPct = 100;
    }
    const remaining = targetWeightKg - latest.weightKg;
    if (
      weeklyRate !== null &&
      Math.abs(weeklyRate) >= 0.05 &&
      Math.sign(remaining) === Math.sign(weeklyRate)
    ) {
      etaWeeks = Math.max(1, Math.round(Math.abs(remaining / weeklyRate)));
    }
  }

  // Weekly means (newest first)
  const byWeek = new Map<string, GymBodyEntry[]>();
  for (const e of valid) {
    const ms = Date.parse(`${e.date}T12:00:00`);
    if (!Number.isFinite(ms)) continue;
    const wkIso = toIsoDay(startOfWeekMondayMs(new Date(ms)));
    const arr = byWeek.get(wkIso) ?? [];
    arr.push(e);
    byWeek.set(wkIso, arr);
  }

  const sortedWeeks = Array.from(byWeek.keys()).sort();
  const weeklyMeans: WeeklyWeightSummary[] = sortedWeeks
    .map((wkIso, idx) => {
      const arr = byWeek.get(wkIso) ?? [];
      const avg = Math.round((arr.reduce((s, e) => s + e.weightKg, 0) / arr.length) * 10) / 10;
      const prevKey = idx > 0 ? sortedWeeks[idx - 1] : null;
      const prevArr = prevKey ? byWeek.get(prevKey) ?? [] : [];
      const prevAvg =
        prevArr.length > 0
          ? prevArr.reduce((s, e) => s + e.weightKg, 0) / prevArr.length
          : null;
      const delta = prevAvg !== null ? Math.round((avg - prevAvg) * 10) / 10 : null;
      return {
        weekStartIso: wkIso,
        label: formatWeekLabel(Date.parse(`${wkIso}T12:00:00`)),
        avg,
        count: arr.length,
        delta
      };
    })
    .reverse();

  return {
    latest,
    minWeight,
    maxWeight,
    weeklyRate,
    weeklyRatePct,
    bmi,
    bmiCategory,
    leanMassKg,
    fatMassKg,
    targetProgressPct,
    etaWeeks,
    trendPoints,
    weeklyMeans
  };
}

/* ===== Structural Balance (Push/Pull, Quad/Posterior, Upper/Lower) ===== */
export interface BalancePair {
  id: string;
  leftLabel: string;
  rightLabel: string;
  leftSets: number;
  rightSets: number;
  leftPct: number;
  status: "balanced" | "left-heavy" | "right-heavy" | "empty";
  advice: string;
}

export function computeStructuralBalance(
  workouts: GymWorkoutLog[],
  customExercises: GymExerciseRaw[],
  windowDays = 28
): BalancePair[] {
  const cutoffMs = Date.now() - windowDays * DAY_MS;
  const sets = {
    push: 0,
    pull: 0,
    quads: 0,
    posterior: 0,
    upper: 0,
    lower: 0
  };

  for (const w of workouts) {
    const ms = Date.parse(w.finishedAt);
    if (!Number.isFinite(ms) || ms < cutoffMs) continue;
    for (const wex of w.exercises) {
      const count = wex.sets.filter((s) => s.done && s.kind !== "warmup").length;
      if (count === 0) continue;
      const ex = findExerciseInCatalogue(wex.exerciseId, customExercises);
      if (!ex) continue;

      if (ex.tg === "pectorals" || ex.tg === "front delts" || ex.tg === "triceps") {
        sets.push += count;
      }
      if (ex.tg === "lats" || ex.tg === "upper back" || ex.tg === "rear delts" || ex.tg === "biceps" || ex.tg === "traps") {
        sets.pull += count;
      }
      if (ex.tg === "quads") {
        sets.quads += count;
      }
      if (ex.tg === "hamstrings" || ex.tg === "glutes" || ex.tg === "spine") {
        sets.posterior += count;
      }
      if (
        ex.bp === "chest" ||
        ex.bp === "back" ||
        ex.bp === "shoulders" ||
        ex.bp === "upper arms" ||
        ex.bp === "lower arms"
      ) {
        sets.upper += count;
      }
      if (ex.bp === "upper legs" || ex.bp === "lower legs") {
        sets.lower += count;
      }
    }
  }

  const buildPair = (
    id: string,
    leftLabel: string,
    rightLabel: string,
    leftSets: number,
    rightSets: number,
    idealLow: number,
    idealHigh: number
  ): BalancePair => {
    const total = leftSets + rightSets;
    if (total === 0) {
      return {
        id,
        leftLabel,
        rightLabel,
        leftSets: 0,
        rightSets: 0,
        leftPct: 50,
        status: "empty",
        advice: "Son 28 günde henüz çalışma seti kaydedilmedi."
      };
    }
    const leftPct = Math.round((leftSets / total) * 100);
    if (leftPct > idealHigh) {
      return {
        id,
        leftLabel,
        rightLabel,
        leftSets,
        rightSets,
        leftPct,
        status: "left-heavy",
        advice: `${leftLabel} hacmi yüksek; denge için biraz daha ${rightLabel.toLocaleLowerCase("tr-TR")} seti ekleyebilirsin.`
      };
    }
    if (leftPct < idealLow) {
      return {
        id,
        leftLabel,
        rightLabel,
        leftSets,
        rightSets,
        leftPct,
        status: "right-heavy",
        advice: `${rightLabel} hacmi önde; denge için ${leftLabel.toLocaleLowerCase("tr-TR")} tarafını artırabilirsin.`
      };
    }
    return {
      id,
      leftLabel,
      rightLabel,
      leftSets,
      rightSets,
      leftPct,
      status: "balanced",
      advice: "İdeal yapısal denge aralığındasın."
    };
  };

  return [
    buildPair("push-pull", "İtiş", "Çekiş", sets.push, sets.pull, 40, 58),
    buildPair("quad-post", "Ön Bacak", "Arka Zincir", sets.quads, sets.posterior, 38, 60),
    buildPair("upper-lower", "Üst Vücut", "Alt Vücut", sets.upper, sets.lower, 50, 72)
  ];
}

/* ===== Barbell Plate Calculator ===== */
export interface PlateBreakdown {
  targetWeight: number;
  barWeight: number;
  achievableWeight: number;
  remainder: number;
  perSide: { weight: number; count: number; color: string }[];
}

const KG_PLATES = [
  { weight: 25, color: "#d64545" },
  { weight: 20, color: "#3b82f6" },
  { weight: 15, color: "#eab308" },
  { weight: 10, color: "#22c55e" },
  { weight: 5, color: "#e5e5e0" },
  { weight: 2.5, color: "#a1a1aa" },
  { weight: 1.25, color: "#71717a" }
];

const LB_PLATES = [
  { weight: 45, color: "#3b82f6" },
  { weight: 35, color: "#eab308" },
  { weight: 25, color: "#22c55e" },
  { weight: 10, color: "#e5e5e0" },
  { weight: 5, color: "#a1a1aa" },
  { weight: 2.5, color: "#71717a" }
];

export function calculateBarbellPlates(
  targetWeight: number,
  barWeight: number,
  unit: "kg" | "lb" = "kg"
): PlateBreakdown {
  const safeTarget = Math.max(0, targetWeight);
  const safeBar = Math.max(0, barWeight);
  const plates = unit === "lb" ? LB_PLATES : KG_PLATES;

  if (safeTarget <= safeBar) {
    return {
      targetWeight: safeTarget,
      barWeight: safeBar,
      achievableWeight: safeBar,
      remainder: 0,
      perSide: []
    };
  }

  let remPerSide = (safeTarget - safeBar) / 2;
  const perSide: { weight: number; count: number; color: string }[] = [];

  for (const p of plates) {
    const count = Math.floor((remPerSide + 0.0001) / p.weight);
    if (count > 0) {
      perSide.push({ weight: p.weight, count, color: p.color });
      remPerSide = Math.round((remPerSide - count * p.weight) * 100) / 100;
    }
  }

  const loadedPerSide = perSide.reduce((s, p) => s + p.weight * p.count, 0);
  const achievableWeight = Math.round((safeBar + loadedPerSide * 2) * 100) / 100;
  const remainder = Math.round((safeTarget - achievableWeight) * 100) / 100;

  return {
    targetWeight: safeTarget,
    barWeight: safeBar,
    achievableWeight,
    remainder,
    perSide
  };
}

