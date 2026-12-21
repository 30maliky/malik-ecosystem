import { useEffect, useMemo, useState } from "react";
import { Dumbbell, Plus } from "lucide-react";
import { Button, EmptyState, useConfirm, useToast } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue, getCachedCatalogue } from "../catalogue";
import { createSessionFromRoutine } from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import type {
  GymActiveSession,
  GymExerciseRaw,
  GymRoutine,
  GymSetLog,
  GymWorkoutExerciseLog
} from "../types";
import { buildExerciseBestMap, computeSessionStats, formatVolume } from "../workoutStats";
import {
  buildFinishedWorkoutLog,
  capitalizeFirst,
  createExerciseBlock,
  filterExercisesByQuery,
  findSwapCandidates,
  getTodayCompletedWorkouts,
  getTodayIsoDate
} from "./workout/helpers";
import { useWorkoutTimers } from "./workout/useWorkoutTimers";
import { RoutinePickerView } from "./workout/RoutinePickerView";
import { FocusStageView } from "./workout/FocusStageView";
import { AddExerciseModal, SwapExerciseModal } from "./workout/ExercisePickerModals";
import {
  ExercisePreviewModal,
  FinishWorkoutModal,
  RestTimerModal
} from "./workout/WorkoutModals";
import "../gym.css";

export function GymWorkoutPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { catalogueReady, data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const session = data.activeSession;
  const unit = data.settings.weightUnit;
  const mediaBaseUrl = data.settings.mediaBaseUrl;

  const [focusIdx, setFocusIdx] = useState(0);
  const [pickedRoutineId, setPickedRoutineId] = useState<string>("");

  const todayIsoDate = useMemo(() => getTodayIsoDate(), []);
  const todayCompletedWorkouts = useMemo(
    () => getTodayCompletedWorkouts(data.workouts, todayIsoDate),
    [data.workouts, todayIsoDate]
  );

  const selectedRoutine = useMemo(() => {
    if (data.routines.length === 0) return null;
    return data.routines.find((r) => r.id === pickedRoutineId) ?? data.routines[0] ?? null;
  }, [data.routines, pickedRoutineId]);

  useEffect(() => {
    if (!session) {
      setFocusIdx(0);
      return;
    }
    if (focusIdx >= session.exercises.length && session.exercises.length > 0) {
      setFocusIdx(session.exercises.length - 1);
    }
  }, [session?.exercises.length, focusIdx, session]);

  const {
    elapsedSec,
    restEndMs,
    restRemainingSec,
    restPct,
    startRestTimer,
    adjustRestTimer,
    cancelRestTimer
  } = useWorkoutTimers({
    session,
    restSound: data.settings.restSound,
    restVibrate: data.settings.restVibrate
  });

  // Modal states
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [swapTargetWex, setSwapTargetWex] = useState<GymWorkoutExerciseLog | null>(null);
  const [swapQuery, setSwapQuery] = useState("");
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishName, setFinishName] = useState("");
  const [finishNote, setFinishNote] = useState("");
  const [previewEx, setPreviewEx] = useState<GymExerciseRaw | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  const bestMap = useMemo(() => buildExerciseBestMap(data.workouts), [data.workouts]);

  const stats = useMemo(() => {
    if (!session) return { completedSets: 0, totalSets: 0, totalVolume: 0, prCount: 0 };
    return computeSessionStats(session, bestMap);
  }, [session, bestMap]);

  const allExercises = useMemo(() => {
    const base = catalogueReady ? getCachedCatalogue() : [];
    return [...data.customExercises, ...base];
  }, [catalogueReady, data.customExercises]);

  const pickerResults = useMemo(
    () => filterExercisesByQuery(allExercises, pickerQuery),
    [allExercises, pickerQuery]
  );

  const swapCandidates = useMemo(() => {
    if (!swapTargetWex) return [];
    const currentEx = findExerciseInCatalogue(swapTargetWex.exerciseId, data.customExercises);
    return findSwapCandidates(allExercises, currentEx, swapQuery);
  }, [swapTargetWex, swapQuery, allExercises, data.customExercises]);

  async function updateSession(updater: (cur: GymActiveSession) => GymActiveSession) {
    if (!session) return;
    await gymActions.setActiveSession(updater(session));
  }

  async function handleStartFromRoutine(routine: GymRoutine) {
    const next = createSessionFromRoutine(routine, data.workouts);
    await gymActions.setActiveSession(next);
    setFocusIdx(0);
    toast({ variant: "success", title: "Antrenman başladı", description: routine.name });
  }

  async function handleAddExercise(ex: GymExerciseRaw) {
    const newBlock = createExerciseBlock(
      ex,
      bestMap.get(ex.id),
      data.settings.defaultRestSec || 90
    );
    const nextIndex = session ? session.exercises.length : 0;
    await updateSession((cur) => ({
      ...cur,
      exercises: [...cur.exercises, newBlock]
    }));
    setFocusIdx(nextIndex);
    toast({
      variant: "success",
      title: "Hareket eklendi",
      description: capitalizeFirst(ex.n)
    });
  }

  async function handleSwapExercise(newEx: GymExerciseRaw) {
    if (!swapTargetWex) return;
    const prev = bestMap.get(newEx.id);
    await updateSession((cur) => ({
      ...cur,
      exercises: cur.exercises.map((wex) => {
        if (wex.id !== swapTargetWex.id) return wex;
        return {
          ...wex,
          exerciseId: newEx.id,
          sets: wex.sets.map((s) => ({
            ...s,
            weight: prev ? prev.bestWeight : s.weight
          }))
        };
      })
    }));
    setSwapTargetWex(null);
    setSwapQuery("");
    toast({
      variant: "success",
      title: "Hareket değiştirildi",
      description: capitalizeFirst(newEx.n)
    });
  }

  async function handleToggleSuperset(index: number) {
    if (!session) return;
    const cur = session.exercises[index];
    if (!cur) return;

    if (cur.supersetGroup) {
      const grp = cur.supersetGroup;
      await updateSession((s) => ({
        ...s,
        exercises: s.exercises.map((e) =>
          e.supersetGroup === grp ? { ...e, supersetGroup: undefined } : e
        )
      }));
      toast({ variant: "info", title: `Süperset ${grp} çözüldü` });
      return;
    }

    const partnerIdx = index + 1 < session.exercises.length ? index + 1 : index - 1;
    if (partnerIdx < 0) {
      toast({ variant: "warning", title: "Süperset için en az 2 hareket gerekli." });
      return;
    }
    const partner = session.exercises[partnerIdx];
    if (!partner) return;

    const used = new Set(session.exercises.map((e) => e.supersetGroup).filter(Boolean));
    const nextLetter = ["A", "B", "C", "D", "E"].find((l) => !used.has(l)) ?? "S";

    await updateSession((s) => ({
      ...s,
      exercises: s.exercises.map((e, i) =>
        i === index || i === partnerIdx ? { ...e, supersetGroup: nextLetter } : e
      )
    }));
    toast({
      variant: "success",
      title: `Süperset ${nextLetter} bağlandı`,
      description: "İki hareketi dönüşümlü yapabilirsin."
    });
  }

  async function handleRemoveExercise(wexId: string, label: string) {
    const ok = await confirm({
      title: "Hareketi Kaldır",
      description: `"${label}" hareketini bu antrenmandan kaldırmak istiyor musun?`,
      confirmLabel: "Kaldır",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await updateSession((cur) => ({
      ...cur,
      exercises: cur.exercises.filter((e) => e.id !== wexId)
    }));
  }

  function handleUpdateSet(
    wexId: string,
    setId: string,
    patch: Partial<GymSetLog>,
    triggerRestSec?: number
  ) {
    void updateSession((cur) => ({
      ...cur,
      exercises: cur.exercises.map((ex) => {
        if (ex.id !== wexId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s))
        };
      })
    }));
    if (triggerRestSec && triggerRestSec > 0) {
      startRestTimer(triggerRestSec);
    }
  }

  function handleAddSet(wexId: string) {
    void updateSession((cur) => ({
      ...cur,
      exercises: cur.exercises.map((ex) => {
        if (ex.id !== wexId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        const nextSet: GymSetLog = {
          id: `set-${Date.now()}-${ex.sets.length}`,
          weight: last ? last.weight : 0,
          reps: last ? last.reps : 10,
          kind: "normal",
          done: false
        };
        return { ...ex, sets: [...ex.sets, nextSet] };
      })
    }));
  }

  function handleRemoveLastSet(wexId: string) {
    void updateSession((cur) => ({
      ...cur,
      exercises: cur.exercises.map((ex) => {
        if (ex.id !== wexId || ex.sets.length <= 1) return ex;
        return { ...ex, sets: ex.sets.slice(0, -1) };
      })
    }));
  }

  async function handleCancelWorkout() {
    const ok = await confirm({
      title: "Antrenmanı İptal Et",
      description: "Devam eden antrenman kaydedilmeden kapatılacak. Emin misin?",
      confirmLabel: "İptal Et",
      cancelLabel: "Devam Et",
      danger: true
    });
    if (!ok) return;
    cancelRestTimer();
    await gymActions.setActiveSession(null);
    toast({ variant: "info", title: "Antrenman iptal edildi" });
  }

  function openFinishModal() {
    if (!session) return;
    setFinishName(session.name);
    setFinishNote(session.note ?? "");
    setFinishOpen(true);
  }

  async function handleFinishConfirm() {
    if (!session) return;
    const log = buildFinishedWorkoutLog({
      session,
      name: finishName,
      note: finishNote,
      elapsedSec,
      stats
    });

    cancelRestTimer();
    await gymActions.finishWorkout(log);
    setFinishOpen(false);
    setFinishNote("");
    toast({
      variant: "success",
      title: "Antrenman kaydedildi",
      description: `${stats.completedSets} set · ${formatVolume(stats.totalVolume, unit)}${
        stats.prCount > 0 ? ` · ${stats.prCount} yeni PR` : ""
      }`
    });
    ctx.navigate("stats");
  }

  function openPreview(exerciseId: string) {
    const ex = findExerciseInCatalogue(exerciseId, data.customExercises);
    if (!ex) return;
    setVideoFailed(false);
    setPreviewEx(ex);
  }

  function markBrokenThumb(exerciseId: string) {
    setBrokenThumbs((prev) => ({ ...prev, [exerciseId]: true }));
  }

  if (!session) {
    return (
      <RoutinePickerView
        routines={data.routines}
        selectedRoutine={selectedRoutine}
        todayCompletedWorkouts={todayCompletedWorkouts}
        customExercises={data.customExercises}
        onSelectRoutine={setPickedRoutineId}
        onStartRoutine={(rtn) => void handleStartFromRoutine(rtn)}
        onGoToRoutines={() => ctx.navigate("routines")}
      />
    );
  }

  const focusedWex = session.exercises[focusIdx] ?? null;
  const focusedEx = focusedWex
    ? findExerciseInCatalogue(focusedWex.exerciseId, data.customExercises)
    : undefined;
  const focusedPrevBest = focusedWex ? bestMap.get(focusedWex.exerciseId) : undefined;
  const nextUndoneSetIdx = focusedWex ? focusedWex.sets.findIndex((s) => !s.done) : -1;

  return (
    <div className="gym-page gym-live-page">
      {session.exercises.length === 0 ? (
        <EmptyState
          icon={<Dumbbell size={26} strokeWidth={1.6} />}
          title="Antrenmana hareket ekle"
          description="6.554 egzersiz içinden istediğin hareketi seçip set ve ağırlık kaydına başla."
          action={
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus size={14} />}
              onClick={() => setPickerOpen(true)}
            >
              Hareket Ekle
            </Button>
          }
        />
      ) : focusedWex ? (
        <FocusStageView
          session={session}
          focusIdx={focusIdx}
          focusedWex={focusedWex}
          focusedEx={focusedEx}
          focusedPrevBest={focusedPrevBest}
          unit={unit}
          mediaBaseUrl={mediaBaseUrl}
          bestMap={bestMap}
          elapsedSec={elapsedSec}
          stats={stats}
          onChangeFocusIdx={setFocusIdx}
          onOpenAddExercise={() => {
            setPickerQuery("");
            setPickerOpen(true);
          }}
          onOpenPreview={openPreview}
          onOpenSwap={(wex) => {
            setSwapQuery("");
            setSwapTargetWex(wex);
          }}
          onToggleSuperset={(idx) => void handleToggleSuperset(idx)}
          onRemoveExercise={(wexId, label) => void handleRemoveExercise(wexId, label)}
          onUpdateSet={handleUpdateSet}
          onAddSet={handleAddSet}
          onRemoveLastSet={handleRemoveLastSet}
          onCancelWorkout={() => void handleCancelWorkout()}
          onOpenFinish={openFinishModal}
        />
      ) : null}

      <RestTimerModal
        open={restEndMs !== null}
        restRemainingSec={restRemainingSec}
        restPct={restPct}
        focusedEx={focusedEx}
        nextUndoneSetIdx={nextUndoneSetIdx}
        onAdjust={adjustRestTimer}
        onSkip={cancelRestTimer}
      />

      <SwapExerciseModal
        open={Boolean(swapTargetWex)}
        query={swapQuery}
        candidates={swapCandidates}
        mediaBaseUrl={mediaBaseUrl}
        brokenThumbs={brokenThumbs}
        onMarkBrokenThumb={markBrokenThumb}
        onQueryChange={setSwapQuery}
        onSelect={(ex) => void handleSwapExercise(ex)}
        onClose={() => setSwapTargetWex(null)}
      />

      <AddExerciseModal
        open={pickerOpen}
        query={pickerQuery}
        results={pickerResults}
        totalCount={allExercises.length}
        mediaBaseUrl={mediaBaseUrl}
        brokenThumbs={brokenThumbs}
        onMarkBrokenThumb={markBrokenThumb}
        onQueryChange={setPickerQuery}
        onAdd={(ex) => void handleAddExercise(ex)}
        onClose={() => setPickerOpen(false)}
      />

      <FinishWorkoutModal
        open={finishOpen}
        elapsedSec={elapsedSec}
        stats={stats}
        unit={unit}
        finishName={finishName}
        finishNote={finishNote}
        onChangeName={setFinishName}
        onChangeNote={setFinishNote}
        onClose={() => setFinishOpen(false)}
        onConfirm={() => void handleFinishConfirm()}
      />

      <ExercisePreviewModal
        exercise={previewEx}
        mediaBaseUrl={mediaBaseUrl}
        videoFailed={videoFailed}
        onVideoError={() => setVideoFailed(true)}
        onClose={() => setPreviewEx(null)}
      />
    </div>
  );
}
