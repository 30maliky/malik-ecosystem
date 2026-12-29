import { useState } from "react";
import { Check, Disc, Minus, Plus, Sparkles, Trophy } from "lucide-react";
import { Button, NumberInput, Tooltip } from "@malik/ui";
import { computePlateBreakdown } from "../../gymAnalytics";
import { useGymStore } from "../../store";
import type { GymSetLog, GymWorkoutExerciseLog } from "../../types";
import { estimateOneRepMax, isSetPR, type ExerciseHistoryBest } from "../../workoutStats";
import { cycleSetKind, setKindLabel, setKindTooltip } from "./helpers";

export interface ExerciseSetTableProps {
  wex: GymWorkoutExerciseLog;
  unit: "kg" | "lb";
  bestMap: Map<string, ExerciseHistoryBest>;
  onUpdateSet: (
    wexId: string,
    setId: string,
    patch: Partial<GymSetLog>,
    triggerRestSec?: number
  ) => void;
  onAddSet: (wexId: string) => void;
  onRemoveLastSet: (wexId: string) => void;
}

/** Aktif hareketin set tablosu, RIR, Plaka Hesaplayıcı ve set ekle/sil alt çubuğu. */
export function ExerciseSetTable({
  wex,
  unit,
  bestMap,
  onUpdateSet,
  onAddSet,
  onRemoveLastSet
}: ExerciseSetTableProps) {
  const { data } = useGymStore();
  const barWeight = data.settings.barWeightKg || (unit === "lb" ? 45 : 20);
  const [plateWeight, setPlateWeight] = useState<number | null>(null);

  const highestWorkingWeight = wex.sets.reduce(
    (max, s) => (s.kind !== "warmup" && s.weight > max ? s.weight : max),
    0
  );
  const activePlateTarget = plateWeight ?? highestWorkingWeight;
  const plateBreakdown =
    plateWeight !== null ? computePlateBreakdown(activePlateTarget, barWeight, unit) : null;

  // Double progression hint: if any completed working set has RIR >= 2, suggest +2.5 kg / +5 lb next
  const readyToProgress = wex.sets.some(
    (s) => s.done && s.kind !== "warmup" && typeof s.rir === "number" && s.rir >= 2 && s.weight > 0
  );
  const stepLoad = unit === "lb" ? 5 : 2.5;

  return (
    <>
      {readyToProgress && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 10px",
            marginBottom: "8px",
            borderRadius: "8px",
            border: "1px solid var(--accent-border, rgba(255,144,0,0.4))",
            background: "var(--accent-soft)",
            color: "var(--accent-text)",
            fontSize: "0.78rem",
            fontWeight: 600
          }}
        >
          <Sparkles size={13} />
          <span>RIR ≥ 2 — Bir sonraki set/seansta +{stepLoad} {unit} deneyebilirsin.</span>
        </div>
      )}

      <div className="gym-set-table">
        <div className="gym-set-head-row">
          <span>SET</span>
          <span>AĞIRLIK ({unit.toUpperCase()})</span>
          <span>TEKRAR</span>
          <span>1RM / RIR</span>
          <span className="gym-set-check-col">OK</span>
        </div>

        {wex.sets.map((set, setIdx) => {
          const pr = isSetPR(set, wex.exerciseId, bestMap);
          const orm =
            set.weight > 0 && set.reps > 0 ? estimateOneRepMax(set.weight, set.reps) : 0;
          const nextRir =
            set.rir === undefined ? 2 : set.rir <= 0 ? undefined : set.rir - 1;
          return (
            <div
              key={set.id}
              className={`gym-set-row ${set.done ? "is-done" : ""} ${
                set.kind === "warmup" ? "is-warmup" : ""
              }`}
            >
              <Tooltip content={setKindTooltip(set.kind)} placement="top">
                <button
                  type="button"
                  className={`gym-set-kind-btn ${
                    set.kind === "warmup" ? "is-warmup" : set.kind === "drop" ? "is-drop" : ""
                  }`}
                  onClick={() => onUpdateSet(wex.id, set.id, { kind: cycleSetKind(set.kind) })}
                >
                  {setKindLabel(set.kind, setIdx)}
                </button>
              </Tooltip>

              <div className="gym-set-ui-input">
                <NumberInput
                  value={set.weight}
                  min={0}
                  max={999}
                  step={2.5}
                  suffix={unit}
                  onChange={(val) => onUpdateSet(wex.id, set.id, { weight: val })}
                />
              </div>

              <div className="gym-set-ui-input">
                <NumberInput
                  value={set.reps}
                  min={0}
                  max={200}
                  step={1}
                  onChange={(val) => onUpdateSet(wex.id, set.id, { reps: Math.round(val) })}
                />
              </div>

              <div className="gym-set-orm-cell" style={{ display: "flex", alignItems: "center", gap: "4px", justifyContent: "center" }}>
                {pr ? (
                  <Tooltip content="Yeni kişisel rekor!" placement="top">
                    <span className="gym-pr-pill">
                      <Trophy size={11} /> PR
                    </span>
                  </Tooltip>
                ) : (
                  <span className="gym-set-orm-val">{orm > 0 ? `${orm}` : "—"}</span>
                )}
                <Tooltip content="RIR (Yedek Tekrar): Tıklayarak 2 → 1 → 0 → kapat" placement="top">
                  <button
                    type="button"
                    onClick={() => onUpdateSet(wex.id, set.id, { rir: nextRir })}
                    style={{
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      padding: "2px 5px",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: set.rir !== undefined ? "var(--surface-elevated)" : "transparent",
                      color: set.rir !== undefined ? "var(--accent-text)" : "var(--text-muted)",
                      cursor: "pointer"
                    }}
                    aria-label="Yedek tekrar (RIR) ayarla"
                  >
                    {set.rir !== undefined ? `R${set.rir}` : "RIR"}
                  </button>
                </Tooltip>
              </div>

              <button
                type="button"
                className={`gym-set-check-btn ${set.done ? "is-done" : ""}`}
                aria-label={set.done ? "Set işaretini kaldır" : "Seti tamamla"}
                onClick={() => {
                  const nextDone = !set.done;
                  onUpdateSet(
                    wex.id,
                    set.id,
                    { done: nextDone },
                    nextDone ? wex.restSec : undefined
                  );
                }}
              >
                <Check size={15} strokeWidth={2.5} />
              </button>
            </div>
          );
        })}
      </div>

      {plateBreakdown && (
        <div
          style={{
            marginTop: "10px",
            padding: "10px 12px",
            borderRadius: "10px",
            border: "1px solid var(--border)",
            background: "var(--surface-elevated)",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            fontSize: "0.8rem"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>
              Plaka Hesaplayıcı ({plateBreakdown.achievableWeight} {unit} · Bar {plateBreakdown.barWeight} {unit})
            </strong>
            <button
              type="button"
              onClick={() => setPlateWeight(null)}
              style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
            >
              Kapat
            </button>
          </div>
          {plateBreakdown.perSide.length === 0 ? (
            <span style={{ color: "var(--text-secondary)" }}>Sadece boş bar ({plateBreakdown.barWeight} {unit}).</span>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Her bir tarafa:</span>
              {plateBreakdown.perSide.map((p, idx) => (
                <span
                  key={`${p}-${idx}`}
                  style={{
                    padding: "2px 8px",
                    borderRadius: "6px",
                    border: "1px solid var(--accent-border, rgba(255,144,0,0.4))",
                    background: "var(--accent-soft)",
                    color: "var(--accent-text)",
                    fontWeight: 700
                  }}
                >
                  {p} {unit}
                </span>
              ))}
              {plateBreakdown.remainder > 0 && (
                <span style={{ color: "var(--text-muted)" }}>
                  (±{plateBreakdown.remainder} {unit} kalan)
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div className="gym-workout-ex-foot">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Plus size={13} />}
          onClick={() => onAddSet(wex.id)}
        >
          Set Ekle
        </Button>
        {wex.sets.length > 1 && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Minus size={13} />}
            onClick={() => onRemoveLastSet(wex.id)}
          >
            Son Seti Sil
          </Button>
        )}
        {highestWorkingWeight > 0 && (
          <Button
            variant={plateWeight !== null ? "soft" : "secondary"}
            size="sm"
            leftIcon={<Disc size={13} />}
            onClick={() =>
              setPlateWeight((prev) => (prev !== null ? null : highestWorkingWeight))
            }
          >
            Plaka ({highestWorkingWeight} {unit})
          </Button>
        )}
      </div>
    </>
  );
}
