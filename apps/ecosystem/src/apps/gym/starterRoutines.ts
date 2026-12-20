import type {
  GymActiveSession,
  GymRoutine,
  GymRoutineExercise,
  GymSetLog,
  GymWorkoutLog
} from "./types";

export interface GymStarterTemplate {
  id: string;
  name: string;
  split: string;
  level: string;
  durationMin: number;
  description: string;
  exercises: GymRoutineExercise[];
}

export const STARTER_ROUTINES: GymStarterTemplate[] = [
  {
    id: "tpl-ppl-push",
    name: "Push — İtiş Günü",
    split: "Push / Pull / Legs",
    level: "Orta",
    durationMin: 55,
    description: "Göğüs, ön/yan omuz ve triceps odaklı klasik hipertrofi itiş günü.",
    exercises: [
      { exerciseId: "0025", sets: 4, reps: "6-8", restSec: 120 },
      { exerciseId: "0314", sets: 3, reps: "8-10", restSec: 90 },
      { exerciseId: "0171", sets: 3, reps: "12-15", restSec: 60 },
      { exerciseId: "0091", sets: 3, reps: "8-10", restSec: 90 },
      { exerciseId: "0334", sets: 4, reps: "12-15", restSec: 60 },
      { exerciseId: "0241", sets: 3, reps: "10-12", restSec: 60 }
    ]
  },
  {
    id: "tpl-ppl-pull",
    name: "Pull — Çekiş Günü",
    split: "Push / Pull / Legs",
    level: "Orta",
    durationMin: 55,
    description: "Kanat, üst sırt, arka omuz ve biceps odaklı dengeli çekiş günü.",
    exercises: [
      { exerciseId: "0652", sets: 3, reps: "6-10", restSec: 120 },
      { exerciseId: "0027", sets: 4, reps: "8-10", restSec: 120 },
      { exerciseId: "0197", sets: 3, reps: "10-12", restSec: 90 },
      { exerciseId: "0163", sets: 3, reps: "10-12", restSec: 90 },
      { exerciseId: "11060", sets: 3, reps: "15", restSec: 60 },
      { exerciseId: "0294", sets: 3, reps: "10-12", restSec: 60 },
      { exerciseId: "0298", sets: 3, reps: "12", restSec: 60 }
    ]
  },
  {
    id: "tpl-ppl-legs",
    name: "Legs — Bacak Günü",
    split: "Push / Pull / Legs",
    level: "Orta",
    durationMin: 60,
    description: "Ön bacak, arka bacak, kalça ve baldır için komple alt vücut günü.",
    exercises: [
      { exerciseId: "0043", sets: 4, reps: "6-8", restSec: 150 },
      { exerciseId: "0085", sets: 4, reps: "8-10", restSec: 120 },
      { exerciseId: "0739", sets: 3, reps: "10-12", restSec: 90 },
      { exerciseId: "0585", sets: 3, reps: "12-15", restSec: 60 },
      { exerciseId: "0586", sets: 3, reps: "12-15", restSec: 60 },
      { exerciseId: "0417", sets: 4, reps: "15", restSec: 60 }
    ]
  },
  {
    id: "tpl-upper",
    name: "Üst Vücut (Upper)",
    split: "Upper / Lower",
    level: "Başlangıç–Orta",
    durationMin: 55,
    description: "Haftada 4 gün Upper/Lower düzeni için dengeli göğüs, sırt, omuz ve kol.",
    exercises: [
      { exerciseId: "0025", sets: 4, reps: "6-8", restSec: 120 },
      { exerciseId: "0027", sets: 4, reps: "8-10", restSec: 120 },
      { exerciseId: "0290", sets: 3, reps: "8-10", restSec: 90 },
      { exerciseId: "0197", sets: 3, reps: "10-12", restSec: 90 },
      { exerciseId: "0334", sets: 3, reps: "12-15", restSec: 60 },
      { exerciseId: "0031", sets: 3, reps: "10-12", restSec: 60 },
      { exerciseId: "0241", sets: 3, reps: "10-12", restSec: 60 }
    ]
  },
  {
    id: "tpl-lower",
    name: "Alt Vücut & Core (Lower)",
    split: "Upper / Lower",
    level: "Başlangıç–Orta",
    durationMin: 50,
    description: "Squat ve RDL temelli bacak kuvveti + merkez bölge (core) stabilizasyonu.",
    exercises: [
      { exerciseId: "0043", sets: 4, reps: "6-8", restSec: 150 },
      { exerciseId: "0085", sets: 3, reps: "8-10", restSec: 120 },
      { exerciseId: "0336", sets: 3, reps: "10", restSec: 90 },
      { exerciseId: "0586", sets: 3, reps: "12", restSec: 60 },
      { exerciseId: "0417", sets: 4, reps: "15", restSec: 60 },
      { exerciseId: "0463", sets: 3, reps: "45sn", restSec: 60 }
    ]
  },
  {
    id: "tpl-fullbody",
    name: "Full Body — Tüm Vücut",
    split: "Full Body",
    level: "Başlangıç",
    durationMin: 50,
    description: "Haftada 3 gün tüm ana kas gruplarını tek seansta çalıştıran verimli program.",
    exercises: [
      { exerciseId: "0043", sets: 3, reps: "8", restSec: 120 },
      { exerciseId: "0025", sets: 3, reps: "8", restSec: 120 },
      { exerciseId: "0027", sets: 3, reps: "8-10", restSec: 90 },
      { exerciseId: "0091", sets: 3, reps: "10", restSec: 90 },
      { exerciseId: "0085", sets: 3, reps: "10", restSec: 120 },
      { exerciseId: "0463", sets: 3, reps: "45sn", restSec: 60 }
    ]
  },
  {
    id: "tpl-5x5",
    name: "5×5 Klasik Güç",
    split: "Güç (5×5)",
    level: "Orta–İleri",
    durationMin: 50,
    description: "Temel bileşik halter hareketleriyle düzenli ağırlık artışı (progressive overload).",
    exercises: [
      { exerciseId: "0043", sets: 5, reps: "5", restSec: 180 },
      { exerciseId: "0025", sets: 5, reps: "5", restSec: 180 },
      { exerciseId: "0027", sets: 5, reps: "5", restSec: 150 },
      { exerciseId: "0032", sets: 1, reps: "5", restSec: 180 },
      { exerciseId: "0251", sets: 3, reps: "8", restSec: 90 }
    ]
  },
  {
    id: "tpl-dumbbell-home",
    name: "Dambıl Ev Programı",
    split: "Ev / Dambıl",
    level: "Başlangıç–Orta",
    durationMin: 40,
    description: "Sadece bir çift ayarlanabilir dambıl ile tüm vücudu hedefleyen ev rutini.",
    exercises: [
      { exerciseId: "1760", sets: 4, reps: "10-12", restSec: 90 },
      { exerciseId: "0289", sets: 4, reps: "10-12", restSec: 90 },
      { exerciseId: "0293", sets: 4, reps: "10-12", restSec: 90 },
      { exerciseId: "0432", sets: 3, reps: "10-12", restSec: 90 },
      { exerciseId: "0290", sets: 3, reps: "10-12", restSec: 90 },
      { exerciseId: "0294", sets: 3, reps: "12", restSec: 60 },
      { exerciseId: "0351", sets: 3, reps: "12", restSec: 60 }
    ]
  },
  {
    id: "tpl-bodyweight",
    name: "Ekipmansız Vücut Ağırlığı",
    split: "Vücut Ağırlığı",
    level: "Her Seviye",
    durationMin: 35,
    description: "Salona gidemediğin günlerde her yerde yapabileceğin kalistenik temel rutin.",
    exercises: [
      { exerciseId: "0662", sets: 4, reps: "12-15", restSec: 60 },
      { exerciseId: "0499", sets: 4, reps: "10-12", restSec: 75 },
      { exerciseId: "0652", sets: 3, reps: "6-10", restSec: 90 },
      { exerciseId: "1460", sets: 3, reps: "12", restSec: 60 },
      { exerciseId: "2921", sets: 3, reps: "10", restSec: 60 },
      { exerciseId: "0463", sets: 3, reps: "45sn", restSec: 45 }
    ]
  }
];

export function cloneTemplateToRoutine(tpl: GymStarterTemplate): GymRoutine {
  const now = new Date().toISOString();
  return {
    id: `rtn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: tpl.name,
    description: tpl.description,
    split: tpl.split,
    exercises: tpl.exercises.map((e) => ({ ...e })),
    createdAt: now,
    updatedAt: now
  };
}

export function estimateRoutineDurationMin(exercises: GymRoutineExercise[]): number {
  if (exercises.length === 0) return 0;
  let totalSec = 0;
  for (const ex of exercises) {
    const sets = Math.max(1, ex.sets || 3);
    const rest = Math.max(30, ex.restSec || 90);
    // ~40s work per set + rest between sets + 45s transition
    totalSec += sets * 40 + Math.max(0, sets - 1) * rest + 45;
  }
  return Math.max(5, Math.round(totalSec / 60));
}

function parseInitialReps(repsSpec: string): number {
  const match = /\d+/.exec(repsSpec);
  return match ? Math.max(1, Number(match[0])) : 10;
}

function findLastExerciseWeights(
  exerciseId: string,
  pastWorkouts: GymWorkoutLog[]
): { weight: number; reps: number }[] | null {
  for (const w of pastWorkouts) {
    const found = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (found && found.sets.length > 0) {
      return found.sets
        .filter((s) => s.done || s.weight > 0)
        .map((s) => ({ weight: s.weight, reps: s.reps }));
    }
  }
  return null;
}

export function createSessionFromRoutine(
  routine: Pick<GymRoutine, "id" | "name" | "exercises">,
  pastWorkouts: GymWorkoutLog[] = []
): GymActiveSession {
  const now = new Date().toISOString();
  const baseId = Date.now();
  return {
    id: `ses-${baseId}`,
    routineId: routine.id,
    name: routine.name,
    startedAt: now,
    exercises: routine.exercises.map((ex, exIdx) => {
      const prev = findLastExerciseWeights(ex.exerciseId, pastWorkouts);
      const targetReps = parseInitialReps(ex.reps);
      const count = Math.max(1, ex.sets || 3);
      const sets: GymSetLog[] = Array.from({ length: count }, (_, setIdx) => {
        const ref = prev?.[setIdx] ?? prev?.[prev.length - 1];
        return {
          id: `set-${baseId}-${exIdx}-${setIdx}`,
          weight: ref ? ref.weight : 0,
          reps: ref ? ref.reps : targetReps,
          kind: "normal",
          done: false
        };
      });
      return {
        id: `wex-${baseId}-${exIdx}`,
        exerciseId: ex.exerciseId,
        restSec: ex.restSec || 90,
        note: ex.note,
        sets
      };
    })
  };
}
