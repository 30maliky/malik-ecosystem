export interface GymExerciseRaw {
  id: string;
  /** Turkish name (or English fallback) */
  n: string;
  /** English name when different from Turkish */
  en?: string;
  /** bodyPart */
  bp: string;
  /** equipment */
  eq: string;
  /** primary target muscle */
  tg: string;
  /** secondary muscles */
  sm?: string[];
  /** category */
  cat: string;
  /** step-by-step instructions */
  ins?: string[];
  /** true for user-created custom exercises */
  custom?: boolean;
}

export interface GymRoutineExercise {
  exerciseId: string;
  sets: number;
  reps: string;
  restSec: number;
  note?: string;
}

export interface GymRoutine {
  id: string;
  name: string;
  description?: string;
  split?: string;
  exercises: GymRoutineExercise[];
  createdAt: string;
  updatedAt: string;
}

export interface GymSetLog {
  id: string;
  weight: number;
  reps: number;
  rir?: number;
  kind?: "normal" | "warmup" | "drop";
  done: boolean;
}

export interface GymWorkoutExerciseLog {
  id: string;
  exerciseId: string;
  restSec: number;
  note?: string;
  /** Optional superset link label (e.g. "A", "B") pairing alternating exercises */
  supersetGroup?: string;
  sets: GymSetLog[];
}

export interface GymWorkoutLog {
  id: string;
  routineId?: string;
  name: string;
  startedAt: string;
  finishedAt: string;
  durationSec: number;
  totalVolume: number;
  totalSets: number;
  prCount: number;
  exercises: GymWorkoutExerciseLog[];
  note?: string;
}

export interface GymActiveSession {
  id: string;
  routineId?: string;
  name: string;
  startedAt: string;
  exercises: GymWorkoutExerciseLog[];
  note?: string;
}

export interface GymBodyEntry {
  id: string;
  date: string;
  weightKg: number;
  bodyFatPct?: number;
  waistCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  note?: string;
}

export interface GymProgressPhoto {
  id: string;
  date: string;
  label?: string;
  /** Compressed JPEG data URL kept in separate gym/photos storage key */
  dataUrl: string;
  weightKg?: number;
  note?: string;
}

export type GymWeekdayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** Ordered list of assigned routine IDs for each weekday (empty array = Rest Day) */
export type GymWeeklyPlan = Record<GymWeekdayKey, string[]>;

export const GYM_WEEKDAYS: { key: GymWeekdayKey; label: string; short: string }[] = [
  { key: "mon", label: "Pazartesi", short: "Pzt" },
  { key: "tue", label: "Salı", short: "Sal" },
  { key: "wed", label: "Çarşamba", short: "Çar" },
  { key: "thu", label: "Perşembe", short: "Per" },
  { key: "fri", label: "Cuma", short: "Cum" },
  { key: "sat", label: "Cumartesi", short: "Cmt" },
  { key: "sun", label: "Pazar", short: "Paz" }
];

export function getTodayWeekdayKey(date: Date = new Date()): GymWeekdayKey {
  const map: GymWeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  return map[date.getDay()] ?? "mon";
}

export interface GymSettings {
  weeklyGoal: number;
  defaultRestSec: number;
  weightUnit: "kg" | "lb";
  /** Optional custom base URL for remote/mobile exercise media (expects /clip/<id>.mp4 and /still/<id>.webp) */
  mediaBaseUrl: string;
  /** Optional user height in cm for BMI & lean body mass calculations */
  heightCm?: number;
  /** Optional target weight in current unit */
  targetWeightKg?: number;
  /** Anatomical silhouette style on muscle map */
  bodySilhouette?: "male" | "female";
  /** Rest timer audio chime */
  restSound?: boolean;
  /** Rest timer mobile vibration */
  restVibrate?: boolean;
  /** Standard barbell weight for plate calculator (default 20 kg / 45 lb) */
  barWeightKg?: number;
}

export interface GymPersistedData {
  routines: GymRoutine[];
  /** Prevents re-seeding starter templates after user intentionally edits/deletes them */
  templatesSeeded?: boolean;
  weeklyPlan: GymWeeklyPlan;
  workouts: GymWorkoutLog[];
  customExercises: GymExerciseRaw[];
  bodyEntries: GymBodyEntry[];
  activeSession: GymActiveSession | null;
  settings: GymSettings;
  updatedAt: string;
}

export const BODY_PART_LABELS: Record<string, string> = {
  back: "Sırt",
  cardio: "Kardiyo",
  chest: "Göğüs",
  "full body": "Tüm Vücut",
  "lower arms": "Ön Kol",
  "lower legs": "Baldır / Alt Bacak",
  neck: "Boyun",
  shoulders: "Omuz",
  "upper arms": "Kol (Biceps / Triceps)",
  "upper legs": "Bacak / Kalça",
  waist: "Karın / Bel"
};

export const TARGET_LABELS: Record<string, string> = {
  abdominals: "Karın",
  abductors: "Kalça Yan (Abduktor)",
  abs: "Karın",
  adductors: "İç Bacak (Adduktor)",
  "ankle stabilizers": "Ayak Bileği Stabilizatörleri",
  ankles: "Ayak Bileği",
  back: "Sırt",
  biceps: "Biceps",
  brachialis: "Brakialis",
  calves: "Baldır",
  "cardiovascular system": "Kardiyo",
  chest: "Göğüs",
  core: "Merkez Bölge (Core)",
  feet: "Ayaklar",
  forearms: "Ön Kol",
  "front delts": "Ön Omuz",
  glutes: "Kalça",
  "grip muscles": "Kavrama Kasları",
  groin: "Kasık",
  hamstrings: "Arka Bacak",
  hands: "Eller",
  "hip flexors": "Kalça Fleksörü",
  "inner thighs": "İç Bacak",
  "latissimus dorsi": "Kanat (Lat)",
  lats: "Kanat (Lat)",
  "levator scapulae": "Üst Sırt / Boyun",
  "lower abs": "Alt Karın",
  "lower back": "Alt Sırt / Bel",
  obliques: "Yan Karın",
  pectorals: "Göğüs",
  quadriceps: "Ön Bacak (Quad)",
  quads: "Ön Bacak (Quad)",
  "rear delts": "Arka Omuz",
  rhomboids: "Romboidler",
  "rotator cuff": "Rotator Manşet",
  "serratus anterior": "Serratus",
  shins: "Kaval Kası",
  "side delts": "Yan Omuz",
  soleus: "Alt Baldır (Soleus)",
  spine: "Bel / Alt Sırt",
  sternocleidomastoid: "Boyun",
  trapezius: "Trapez",
  traps: "Trapez",
  triceps: "Triceps",
  "upper back": "Üst Sırt",
  "upper chest": "Üst Göğüs",
  "wrist extensors": "Bilek Ekstansörleri",
  "wrist flexors": "Bilek Fleksörleri",
  wrists: "Bilekler"
};

export const EQUIPMENT_LABELS: Record<string, string> = {
  assisted: "Destekli Makine",
  band: "Direnç Bandı",
  barbell: "Halter (Barbell)",
  "body weight": "Vücut Ağırlığı",
  "bosu ball": "Bosu Topu",
  cable: "Kablo (Cable)",
  dumbbell: "Dambıl",
  "elliptical machine": "Eliptik Bisiklet",
  "ez barbell": "Z-Bar",
  hammer: "Hammer Makine",
  kettlebell: "Kettlebell",
  landmine: "Landmine",
  "leverage machine": "Makine",
  macebell: "Macebell",
  "massage ball": "Masaj Topu",
  "medicine ball": "Sağlık Topu",
  "olympic barbell": "Olimpik Halter",
  "resistance band": "Direnç Bandı",
  roller: "Foam Roller",
  rope: "İp / Halat",
  sandbag: "Kum Torbası",
  "skierg machine": "SkiErg",
  "sled machine": "Kızak",
  "smith machine": "Smith Machine",
  "stability ball": "Pilates Topu",
  "stationary bike": "Sabit Bisiklet",
  "stepmill machine": "Merdiven Makinesi",
  "suspension trainer": "TRX / Askı",
  tire: "Lastik",
  "trap bar": "Trap Bar",
  "upper body ergometer": "Üst Vücut Ergometresi",
  "weight plate": "Ağırlık Plakası",
  weighted: "Ek Ağırlıklı",
  "wheel roller": "Karın Tekerleği"
};

export const CATEGORY_LABELS: Record<string, string> = {
  calisthenics: "Kalistenik",
  cardio: "Kardiyo",
  combat: "Dövüş / Kondisyon",
  isometric: "İzometrik",
  mobility: "Mobilite",
  olympic: "Olimpik",
  pilates: "Pilates",
  plyometrics: "Pliyometrik",
  rehab: "Rehabilitasyon",
  strength: "Güç / Hipertrofi",
  stretching: "Esneme",
  yoga: "Yoga"
};

export function labelBodyPart(key: string): string {
  return BODY_PART_LABELS[key] ?? key;
}

export function labelTarget(key: string): string {
  return TARGET_LABELS[key] ?? key;
}

export function labelEquipment(key: string): string {
  return EQUIPMENT_LABELS[key] ?? key;
}

export function labelCategory(key: string): string {
  return CATEGORY_LABELS[key] ?? key;
}
