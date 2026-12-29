import { useEffect, useState } from "react";
import type { BodyPathsData, BodyViewPaths } from "../bodyPaths";

export type BodyMuscleSlug =
  | "chest"
  | "abs"
  | "obliques"
  | "biceps"
  | "triceps"
  | "deltoids"
  | "trapezius"
  | "upper-back"
  | "lower-back"
  | "forearm"
  | "quadriceps"
  | "hamstring"
  | "gluteal"
  | "adductors"
  | "calves"
  | "tibialis"
  | "serratus"
  | "hip-flexors";

export const INERT_SLUGS = ["head", "hair", "neck", "hands", "knees", "ankles", "feet"] as const;

export const BODY_MUSCLE_SLUGS: BodyMuscleSlug[] = [
  "chest",
  "deltoids",
  "trapezius",
  "upper-back",
  "lower-back",
  "biceps",
  "triceps",
  "forearm",
  "abs",
  "obliques",
  "serratus",
  "quadriceps",
  "hamstring",
  "gluteal",
  "adductors",
  "hip-flexors",
  "calves",
  "tibialis"
];

export const BODY_MUSCLE_LABELS: Record<BodyMuscleSlug, string> = {
  chest: "Göğüs",
  deltoids: "Omuzlar",
  trapezius: "Trapez",
  "upper-back": "Üst Sırt & Kanat",
  "lower-back": "Bel / Alt Sırt",
  biceps: "Biceps",
  triceps: "Triceps",
  forearm: "Ön Kol",
  abs: "Karın",
  obliques: "Yan Karın",
  serratus: "Serratus",
  quadriceps: "Ön Bacak",
  hamstring: "Arka Bacak",
  gluteal: "Kalça",
  adductors: "İç Bacak",
  "hip-flexors": "Kalça Fleksörü",
  calves: "Baldır",
  tibialis: "Kaval Kası"
};

/** Maps catalogue `tg` (target muscle) keys to anatomical SVG slugs. */
export const TARGET_TO_BODY_SLUG: Record<string, BodyMuscleSlug> = {
  pectorals: "chest",
  chest: "chest",
  "upper chest": "chest",
  "lower chest": "chest",
  "front delts": "deltoids",
  "side delts": "deltoids",
  "rear delts": "deltoids",
  delts: "deltoids",
  deltoids: "deltoids",
  shoulders: "deltoids",
  traps: "trapezius",
  trapezius: "trapezius",
  "levator scapulae": "trapezius",
  lats: "upper-back",
  "latissimus dorsi": "upper-back",
  "upper back": "upper-back",
  rhomboids: "upper-back",
  back: "upper-back",
  spine: "lower-back",
  "lower back": "lower-back",
  "erector spinae": "lower-back",
  biceps: "biceps",
  brachialis: "biceps",
  triceps: "triceps",
  forearms: "forearm",
  wrists: "forearm",
  abs: "abs",
  abdominals: "abs",
  core: "abs",
  "lower abs": "abs",
  obliques: "obliques",
  "serratus anterior": "serratus",
  quads: "quadriceps",
  quadriceps: "quadriceps",
  hamstrings: "hamstring",
  glutes: "gluteal",
  "gluteus maximus": "gluteal",
  abductors: "gluteal",
  adductors: "adductors",
  "hip flexors": "hip-flexors",
  calves: "calves",
  soleus: "calves",
  gastrocnemius: "calves",
  shins: "tibialis",
  tibialis: "tibialis"
};

/** Maps an anatomical SVG slug back to matching catalogue `tg` target keys. */
export const BODY_SLUG_TO_TARGETS: Record<BodyMuscleSlug, string[]> = {
  chest: ["pectorals"],
  deltoids: ["front delts", "side delts", "rear delts"],
  trapezius: ["traps", "levator scapulae"],
  "upper-back": ["lats", "upper back"],
  "lower-back": ["spine"],
  biceps: ["biceps"],
  triceps: ["triceps"],
  forearm: ["forearms"],
  abs: ["abs"],
  obliques: ["obliques"],
  serratus: ["serratus anterior"],
  quadriceps: ["quads"],
  hamstring: ["hamstrings"],
  gluteal: ["glutes", "abductors"],
  adductors: ["adductors"],
  "hip-flexors": ["hip flexors"],
  calves: ["calves"],
  tibialis: ["shins"]
};

let cachedPaths: BodyPathsData | null = null;
let pendingLoad: Promise<BodyPathsData> | null = null;

function useBodyPaths(): BodyPathsData | null {
  const [paths, setPaths] = useState<BodyPathsData | null>(cachedPaths);

  useEffect(() => {
    if (cachedPaths) return;
    let alive = true;
    pendingLoad =
      pendingLoad ||
      import("../bodyPaths.js").then((mod) => {
        cachedPaths = mod.default as BodyPathsData;
        return cachedPaths;
      });
    pendingLoad
      .then((data) => {
        if (alive) setPaths(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  return paths;
}

export interface MuscleBodyMapProps {
  /** 0..4 heat intensity per anatomical muscle slug */
  levels?: Partial<Record<BodyMuscleSlug, number>>;
  /** Currently selected muscle slug(s) for interactive filtering */
  selected?: BodyMuscleSlug[];
  /** Callback when user clicks a muscle on the SVG */
  onToggleMuscle?: (slug: BodyMuscleSlug) => void;
  /** Male or female silhouette */
  silhouette?: "male" | "female";
  /** Compact height variant */
  compact?: boolean;
  /** Show Az → Çok intensity legend */
  showLegend?: boolean;
}

function BodyHalfSvg({
  view,
  levels,
  selectedSet,
  onToggleMuscle
}: {
  view: BodyViewPaths;
  levels: Partial<Record<BodyMuscleSlug, number>>;
  selectedSet: Set<BodyMuscleSlug>;
  onToggleMuscle?: (slug: BodyMuscleSlug) => void;
}) {
  return (
    <svg
      className="gym-bm-svg"
      viewBox={view.vb}
      role={onToggleMuscle ? "group" : "img"}
      aria-label="Anatomik kas haritası"
    >
      {INERT_SLUGS.map((slug) =>
        (view.p[slug] ?? []).map((d, idx) => (
          <path key={`inert-${slug}-${idx}`} className="gym-bm-inert" d={d} />
        ))
      )}
      {BODY_MUSCLE_SLUGS.map((slug) =>
        (view.p[slug] ?? []).map((d, idx) => {
          const lvl = Math.max(0, Math.min(4, Math.round(levels[slug] ?? 0)));
          const isSel = selectedSet.has(slug);
          return (
            <path
              key={`m-${slug}-${idx}`}
              d={d}
              className={`gym-bm-muscle l${lvl} ${isSel ? "is-selected" : ""} ${
                onToggleMuscle ? "is-interactive" : ""
              }`}
              onClick={onToggleMuscle ? () => onToggleMuscle(slug) : undefined}
            >
              <title>{BODY_MUSCLE_LABELS[slug]}</title>
            </path>
          );
        })
      )}
    </svg>
  );
}

export function MuscleBodyMap({
  levels = {},
  selected = [],
  onToggleMuscle,
  silhouette = "male",
  compact = false,
  showLegend = false
}: MuscleBodyMapProps) {
  const paths = useBodyPaths();
  const genderPaths = paths ? paths[silhouette] ?? paths.male : null;
  const selectedSet = new Set<BodyMuscleSlug>(selected);

  return (
    <div className={`gym-bm-wrap ${compact ? "is-compact" : ""}`}>
      {genderPaths ? (
        <div className="gym-bm-pair">
          <BodyHalfSvg
            view={genderPaths.front}
            levels={levels}
            selectedSet={selectedSet}
            onToggleMuscle={onToggleMuscle}
          />
          <BodyHalfSvg
            view={genderPaths.back}
            levels={levels}
            selectedSet={selectedSet}
            onToggleMuscle={onToggleMuscle}
          />
        </div>
      ) : (
        <div className="gym-bm-placeholder" aria-hidden="true" />
      )}

      {showLegend && (
        <div className="gym-hm-legend">
          <span>Az</span>
          <span className="gym-hm-cell l0" />
          <span className="gym-hm-cell l1" />
          <span className="gym-hm-cell l2" />
          <span className="gym-hm-cell l3" />
          <span className="gym-hm-cell l4" />
          <span>Çok</span>
        </div>
      )}
    </div>
  );
}
