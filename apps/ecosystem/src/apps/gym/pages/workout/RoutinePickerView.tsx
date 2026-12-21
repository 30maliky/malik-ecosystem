import { CheckCircle2, Clock, Dumbbell, Play } from "lucide-react";
import { Badge, Button, EmptyState } from "@malik/ui";
import { findExerciseInCatalogue } from "../../catalogue";
import { estimateRoutineDurationMin } from "../../starterRoutines";
import type { GymExerciseRaw, GymRoutine, GymWorkoutLog } from "../../types";
import { capitalizeFirst } from "./helpers";

export interface RoutinePickerViewProps {
  routines: GymRoutine[];
  selectedRoutine: GymRoutine | null;
  todayCompletedWorkouts: GymWorkoutLog[];
  customExercises: GymExerciseRaw[];
  onSelectRoutine: (routineId: string) => void;
  onStartRoutine: (routine: GymRoutine) => void;
  onGoToRoutines: () => void;
}

/** Aktif antrenman yokken gösterilen program seçici ve önizleme ekranı. */
export function RoutinePickerView({
  routines,
  selectedRoutine,
  todayCompletedWorkouts,
  customExercises,
  onSelectRoutine,
  onStartRoutine,
  onGoToRoutines
}: RoutinePickerViewProps) {
  return (
    <div className="gym-page">
      {todayCompletedWorkouts.length > 0 && (
        <div className="gym-today-done-strip">
          <CheckCircle2 size={15} />
          <span>
            Bugün tamamlandı:{" "}
            <strong>{todayCompletedWorkouts.map((w) => w.name).join(", ")}</strong>
          </span>
        </div>
      )}

      {routines.length === 0 ? (
        <EmptyState
          icon={<Dumbbell size={28} strokeWidth={1.6} />}
          title="Henüz kayıtlı program yok"
          description="Programlar sayfasından program eklediğinde buradan tek tıkla başlatabilirsin."
          action={
            <Button variant="primary" size="sm" onClick={onGoToRoutines}>
              Programlara Git
            </Button>
          }
        />
      ) : (
        <div className="gym-workout-picker-layout">
          <div className="gym-workout-picker-list" role="listbox" aria-label="Program seç">
            {routines.map((rtn) => {
              const isSelected = selectedRoutine?.id === rtn.id;
              const estMin = estimateRoutineDurationMin(rtn.exercises);
              return (
                <button
                  key={rtn.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`gym-workout-pick-item ${isSelected ? "is-selected" : ""}`}
                  onClick={() => onSelectRoutine(rtn.id)}
                >
                  <div className="gym-workout-pick-top">
                    <span className="gym-workout-pick-name">{rtn.name}</span>
                    {rtn.split && (
                      <Badge variant={isSelected ? "accent" : "neutral"}>{rtn.split}</Badge>
                    )}
                  </div>
                  <span className="gym-workout-pick-meta">
                    {rtn.exercises.length} hareket ·{" "}
                    {rtn.exercises.reduce((a, e) => a + e.sets, 0)} set · ~{estMin} dk
                  </span>
                </button>
              );
            })}
          </div>

          {selectedRoutine && (
            <section className="gym-panel gym-workout-preview-panel">
              <div className="gym-panel-head">
                <div>
                  <div className="gym-routine-card-title-wrap">
                    <h2 className="gym-panel-title">{selectedRoutine.name}</h2>
                    {selectedRoutine.split && (
                      <Badge variant="neutral">{selectedRoutine.split}</Badge>
                    )}
                  </div>
                  <p className="gym-panel-desc">
                    <Clock size={11} style={{ verticalAlign: "-1px" }} /> ~
                    {estimateRoutineDurationMin(selectedRoutine.exercises)} dk ·{" "}
                    {selectedRoutine.exercises.length} hareket ·{" "}
                    {selectedRoutine.exercises.reduce((a, e) => a + e.sets, 0)} set
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<Play size={14} />}
                  onClick={() => onStartRoutine(selectedRoutine)}
                >
                  Antrenmanı Başlat
                </Button>
              </div>

              <div className="gym-dash-ex-grid">
                {selectedRoutine.exercises.map((item, idx) => {
                  const ex = findExerciseInCatalogue(item.exerciseId, customExercises);
                  return (
                    <div
                      key={`${selectedRoutine.id}-${item.exerciseId}-${idx}`}
                      className="gym-dash-ex-item"
                    >
                      <span className="gym-routine-ex-idx">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="gym-routine-ex-name">
                        {ex ? capitalizeFirst(ex.n) : item.exerciseId}
                      </span>
                      <span className="gym-routine-ex-spec">
                        {item.sets}×{item.reps}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
