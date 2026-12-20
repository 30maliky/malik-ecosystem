import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Link2,
  Minus,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  VideoOff,
  X
} from "lucide-react";
import {
  Badge,
  Button,
  DropdownMenu,
  EmptyState,
  Input,
  Modal,
  NumberInput,
  Scroll,
  Textarea,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import {
  findExerciseInCatalogue,
  getCachedCatalogue,
  getExerciseStillUrl,
  getExerciseVideoUrl
} from "../catalogue";
import {
  createSessionFromRoutine,
  estimateRoutineDurationMin
} from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import {
  labelBodyPart,
  labelCategory,
  labelEquipment,
  labelTarget,
  type GymActiveSession,
  type GymExerciseRaw,
  type GymRoutine,
  type GymSetLog,
  type GymWorkoutExerciseLog,
  type GymWorkoutLog
} from "../types";
import {
  buildExerciseBestMap,
  computeSessionStats,
  estimateOneRepMax,
  formatDurationClock,
  formatVolume,
  isSetPR,
  playRestCompleteFeedback
} from "../workoutStats";
import "../gym.css";

function capitalizeFirst(str: string): string {
  if (!str) return "";
  return str.charAt(0).toLocaleUpperCase("tr-TR") + str.slice(1);
}

function normalizeSearch(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function cycleSetKind(kind?: GymSetLog["kind"]): GymSetLog["kind"] {
  if (!kind || kind === "normal") return "warmup";
  if (kind === "warmup") return "drop";
  return "normal";
}

function setKindLabel(kind: GymSetLog["kind"] | undefined, index: number): string {
  if (kind === "warmup") return "I";
  if (kind === "drop") return "D";
  return String(index + 1);
}

function setKindTooltip(kind?: GymSetLog["kind"]): string {
  if (kind === "warmup") return "Isınma seti (değiştirmek için tıkla)";
  if (kind === "drop") return "Drop set (değiştirmek için tıkla)";
  return "Normal set (Isınma / Drop için tıkla)";
}

export function GymWorkoutPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { catalogueReady, data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const session = data.activeSession;
  const unit = data.settings.weightUnit;
  const mediaBaseUrl = data.settings.mediaBaseUrl;

  const [focusIdx, setFocusIdx] = useState(0);
  const [videoExpanded, setVideoExpanded] = useState(true);
  const [videoPaused, setVideoPaused] = useState(false);
  const [focusVideoFailed, setFocusVideoFailed] = useState(false);
  const focusVideoRef = useRef<HTMLVideoElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [pickedRoutineId, setPickedRoutineId] = useState<string>("");

  const todayIsoDate = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const todayCompletedWorkouts = useMemo(() => {
    return data.workouts.filter((w) => {
      const ms = Date.parse(w.finishedAt);
      if (!Number.isFinite(ms)) return false;
      const d = new Date(ms);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      return iso === todayIsoDate;
    });
  }, [data.workouts, todayIsoDate]);

  const selectedRoutine = useMemo(() => {
    if (data.routines.length === 0) return null;
    return data.routines.find((r) => r.id === pickedRoutineId) ?? data.routines[0] ?? null;
  }, [data.routines, pickedRoutineId]);

  // Clamp focusIdx when exercises change
  useEffect(() => {
    if (!session) {
      setFocusIdx(0);
      return;
    }
    if (focusIdx >= session.exercises.length && session.exercises.length > 0) {
      setFocusIdx(session.exercises.length - 1);
    }
  }, [session?.exercises.length, focusIdx, session]);

  useEffect(() => {
    setFocusVideoFailed(false);
    setVideoPaused(false);
  }, [focusIdx, session?.exercises[focusIdx]?.exerciseId]);

  // Live elapsed clock
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    if (!session) {
      setElapsedSec(0);
      return;
    }
    const startMs = Date.parse(session.startedAt);
    const update = () => {
      if (!Number.isFinite(startMs)) return;
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [session?.id, session?.startedAt]);

  // Rest countdown timer (timestamp-based)
  const [restEndMs, setRestEndMs] = useState<number | null>(null);
  const [restTotalSec, setRestTotalSec] = useState<number>(90);
  const [restRemainingSec, setRestRemainingSec] = useState<number>(0);
  const restAlertedRef = useRef(false);

  useEffect(() => {
    if (restEndMs === null) {
      setRestRemainingSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((restEndMs - Date.now()) / 1000));
      setRestRemainingSec(rem);
      if (rem === 0 && !restAlertedRef.current) {
        restAlertedRef.current = true;
        playRestCompleteFeedback({
          sound: data.settings.restSound,
          vibrate: data.settings.restVibrate
        });
        toast({
          variant: "info",
          title: "Dinlenme süresi doldu",
          description: "Sıradaki sete geçebilirsin."
        });
        setRestEndMs(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [restEndMs, toast, data.settings.restSound, data.settings.restVibrate]);

  function startRestTimer(seconds: number) {
    const safe = Math.max(15, Math.min(600, Math.round(seconds)));
    restAlertedRef.current = false;
    setRestTotalSec(safe);
    setRestEndMs(Date.now() + safe * 1000);
    setRestRemainingSec(safe);
  }

  function adjustRestTimer(deltaSec: number) {
    if (restEndMs === null) return;
    const nextEnd = restEndMs + deltaSec * 1000;
    const rem = Math.ceil((nextEnd - Date.now()) / 1000);
    if (rem <= 0) {
      setRestEndMs(null);
      setRestRemainingSec(0);
      return;
    }
    setRestTotalSec((prev) => Math.max(prev, rem));
    setRestEndMs(nextEnd);
    setRestRemainingSec(rem);
  }

  function cancelRestTimer() {
    setRestEndMs(null);
    setRestRemainingSec(0);
  }

  // Modals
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

  const pickerResults = useMemo(() => {
    const q = normalizeSearch(pickerQuery.trim());
    if (!q) return allExercises.slice(0, 30);
    const out: GymExerciseRaw[] = [];
    for (const ex of allExercises) {
      const hay = normalizeSearch(
        `${ex.n} ${ex.en ?? ""} ${labelTarget(ex.tg)} ${labelEquipment(ex.eq)}`
      );
      if (hay.includes(q)) {
        out.push(ex);
        if (out.length >= 36) break;
      }
    }
    return out;
  }, [allExercises, pickerQuery]);

  // Same-muscle alternatives for Swap
  const swapCandidates = useMemo(() => {
    if (!swapTargetWex) return [];
    const currentEx = findExerciseInCatalogue(swapTargetWex.exerciseId, data.customExercises);
    const q = normalizeSearch(swapQuery.trim());
    const pool = currentEx
      ? allExercises.filter((e) => e.id !== currentEx.id && e.tg === currentEx.tg)
      : allExercises;

    if (!q) return pool.slice(0, 36);
    const out: GymExerciseRaw[] = [];
    for (const ex of pool) {
      const hay = normalizeSearch(`${ex.n} ${ex.en ?? ""} ${labelEquipment(ex.eq)}`);
      if (hay.includes(q)) {
        out.push(ex);
        if (out.length >= 36) break;
      }
    }
    return out;
  }, [swapTargetWex, swapQuery, allExercises, data.customExercises]);

  async function updateSession(updater: (cur: GymActiveSession) => GymActiveSession) {
    if (!session) return;
    await gymActions.setActiveSession(updater(session));
  }

  async function handleStartEmptyWorkout() {
    const now = new Date().toISOString();
    const blank: GymActiveSession = {
      id: `ses-${Date.now()}`,
      name: "Serbest Antrenman",
      startedAt: now,
      exercises: []
    };
    await gymActions.setActiveSession(blank);
    setFocusIdx(0);
    setPickerOpen(true);
  }

  async function handleStartFromRoutine(routine: GymRoutine) {
    const next = createSessionFromRoutine(routine, data.workouts);
    await gymActions.setActiveSession(next);
    setFocusIdx(0);
    toast({ variant: "success", title: "Antrenman başladı", description: routine.name });
  }

  async function handleAddExercise(ex: GymExerciseRaw) {
    const baseId = Date.now();
    const prev = bestMap.get(ex.id);
    const newBlock: GymWorkoutExerciseLog = {
      id: `wex-${baseId}`,
      exerciseId: ex.id,
      restSec: data.settings.defaultRestSec || 90,
      sets: [0, 1, 2].map((idx) => ({
        id: `set-${baseId}-${idx}`,
        weight: prev ? prev.bestWeight : 0,
        reps: prev ? prev.bestReps : 10,
        kind: "normal",
        done: false
      }))
    };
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
      // Unlink this superset group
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
    const letters = ["A", "B", "C", "D", "E"];
    const nextLetter = letters.find((l) => !used.has(l)) ?? "S";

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

  function handleChangeRest(wexId: string, nextRestSec: number) {
    void updateSession((cur) => ({
      ...cur,
      exercises: cur.exercises.map((ex) =>
        ex.id === wexId ? { ...ex, restSec: nextRestSec } : ex
      )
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
    const finishedAt = new Date().toISOString();
    const completedExercises = session.exercises
      .map((ex) => ({
        ...ex,
        sets: ex.sets.filter((s) => s.done)
      }))
      .filter((ex) => ex.sets.length > 0);

    const log: GymWorkoutLog = {
      id: `wrk-${Date.now()}`,
      routineId: session.routineId,
      name: finishName.trim() || session.name,
      startedAt: session.startedAt,
      finishedAt,
      durationSec: Math.max(1, elapsedSec),
      totalVolume: stats.totalVolume,
      totalSets: stats.completedSets,
      prCount: stats.prCount,
      exercises: completedExercises.length > 0 ? completedExercises : session.exercises,
      note: finishNote.trim() || undefined
    };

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

  function toggleFocusVideoPlayback() {
    const vid = focusVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setVideoPaused(false);
    } else {
      vid.pause();
      setVideoPaused(true);
    }
  }

  const previewVideoUrl = previewEx ? getExerciseVideoUrl(previewEx.id, mediaBaseUrl) : null;
  const previewStillUrl = previewEx ? getExerciseStillUrl(previewEx.id, mediaBaseUrl) : null;

  /* ===== NO ACTIVE SESSION VIEW (ULTRA-CLEAN DIRECT PROGRAM PICKER) ===== */
  if (!session) {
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

        {data.routines.length === 0 ? (
          <EmptyState
            icon={<Dumbbell size={28} strokeWidth={1.6} />}
            title="Henüz kayıtlı program yok"
            description="Programlar sayfasından program eklediğinde buradan tek tıkla başlatabilirsin."
            action={
              <Button variant="primary" size="sm" onClick={() => ctx.navigate("routines")}>
                Programlara Git
              </Button>
            }
          />
        ) : (
          <div className="gym-workout-picker-layout">
            {/* Program Picker List */}
            <div className="gym-workout-picker-list" role="listbox" aria-label="Program seç">
              {data.routines.map((rtn) => {
                const isSelected = selectedRoutine?.id === rtn.id;
                const estMin = estimateRoutineDurationMin(rtn.exercises);
                return (
                  <button
                    key={rtn.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`gym-workout-pick-item ${isSelected ? "is-selected" : ""}`}
                    onClick={() => setPickedRoutineId(rtn.id)}
                  >
                    <div className="gym-workout-pick-top">
                      <span className="gym-workout-pick-name">{rtn.name}</span>
                      {rtn.split && <Badge variant={isSelected ? "accent" : "neutral"}>{rtn.split}</Badge>}
                    </div>
                    <span className="gym-workout-pick-meta">
                      {rtn.exercises.length} hareket ·{" "}
                      {rtn.exercises.reduce((a, e) => a + e.sets, 0)} set · ~{estMin} dk
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Program Preview & Single Primary Start CTA */}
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
                    onClick={() => void handleStartFromRoutine(selectedRoutine)}
                  >
                    Antrenmanı Başlat
                  </Button>
                </div>

                <div className="gym-dash-ex-grid">
                  {selectedRoutine.exercises.map((item, idx) => {
                    const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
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

  /* ===== RENDER REUSABLE SET TABLE FOR AN EXERCISE ===== */
  function renderExerciseSetTable(wex: GymWorkoutExerciseLog) {
    return (
      <>
        <div className="gym-set-table">
          <div className="gym-set-head-row">
            <span>SET</span>
            <span>AĞIRLIK ({unit.toUpperCase()})</span>
            <span>TEKRAR</span>
            <span>1RM</span>
            <span className="gym-set-check-col">OK</span>
          </div>

          {wex.sets.map((set, setIdx) => {
            const pr = isSetPR(set, wex.exerciseId, bestMap);
            const orm =
              set.weight > 0 && set.reps > 0 ? estimateOneRepMax(set.weight, set.reps) : 0;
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
                    onClick={() =>
                      handleUpdateSet(wex.id, set.id, { kind: cycleSetKind(set.kind) })
                    }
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
                    onChange={(val) => handleUpdateSet(wex.id, set.id, { weight: val })}
                  />
                </div>

                <div className="gym-set-ui-input">
                  <NumberInput
                    value={set.reps}
                    min={0}
                    max={200}
                    step={1}
                    onChange={(val) => handleUpdateSet(wex.id, set.id, { reps: Math.round(val) })}
                  />
                </div>

                <div className="gym-set-orm-cell">
                  {pr ? (
                    <span className="gym-pr-pill" title="Yeni kişisel rekor!">
                      <Trophy size={11} /> PR
                    </span>
                  ) : (
                    <span className="gym-set-orm-val">{orm > 0 ? `${orm}` : "—"}</span>
                  )}
                </div>

                <button
                  type="button"
                  className={`gym-set-check-btn ${set.done ? "is-done" : ""}`}
                  aria-label={set.done ? "Set işaretini kaldır" : "Seti tamamla"}
                  onClick={() => {
                    const nextDone = !set.done;
                    handleUpdateSet(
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

        <div className="gym-workout-ex-foot">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Plus size={13} />}
            onClick={() => handleAddSet(wex.id)}
          >
            Set Ekle
          </Button>
          {wex.sets.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Minus size={13} />}
              onClick={() => handleRemoveLastSet(wex.id)}
            >
              Son Seti Sil
            </Button>
          )}
        </div>
      </>
    );
  }

  /* ===== ACTIVE SESSION VIEW ===== */
  const restPct =
    restEndMs !== null && restTotalSec > 0
      ? Math.max(0, Math.min(100, (restRemainingSec / restTotalSec) * 100))
      : 0;

  const focusedWex = session.exercises[focusIdx] ?? null;
  const focusedEx = focusedWex
    ? findExerciseInCatalogue(focusedWex.exerciseId, data.customExercises)
    : undefined;
  const focusedVideoUrl = focusedEx ? getExerciseVideoUrl(focusedEx.id, mediaBaseUrl) : null;
  const focusedStillUrl = focusedEx ? getExerciseStillUrl(focusedEx.id, mediaBaseUrl) : null;
  const focusedPrevBest = focusedWex ? bestMap.get(focusedWex.exerciseId) : undefined;
  const sessionProgressPct =
    stats.totalSets > 0 ? Math.min(100, Math.round((stats.completedSets / stats.totalSets) * 100)) : 0;

  const restRingRadius = 74;
  const restRingCircumference = 2 * Math.PI * restRingRadius;
  const restRingOffset = restRingCircumference * (1 - restPct / 100);
  const nextUndoneSetIdx = focusedWex ? focusedWex.sets.findIndex((s) => !s.done) : -1;

  function handleStageTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  }

  function handleStageTouchEnd(e: React.TouchEvent) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t || !session) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0 && focusIdx < session.exercises.length - 1) {
      setFocusIdx((i) => i + 1);
    } else if (dx > 0 && focusIdx > 0) {
      setFocusIdx((i) => i - 1);
    }
  }

  return (
    <div className="gym-page gym-live-page">
      {/* Empty Session */}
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
        /* ===== FOCUS MODE (PC: Left/Right < > Arrows · Mobile: Horizontal Touch Swipe) ===== */
        <div
          className="gym-focus-stage-wrap"
          onTouchStart={handleStageTouchStart}
          onTouchEnd={handleStageTouchEnd}
        >
          {/* PC Left Side Arrow */}
          <button
            type="button"
            className="gym-stage-arrow is-left"
            disabled={focusIdx <= 0}
            onClick={() => setFocusIdx((i) => Math.max(0, i - 1))}
            aria-label="Önceki hareket"
          >
            <ChevronLeft size={20} />
          </button>

          {/* Center Focus Column */}
          <div className="gym-focus-shell">
            {/* Minimal Numbered Stepper Pills */}
            <div className="gym-focus-stepper is-centered">
              <div className="gym-focus-pills">
                {session.exercises.map((wex, idx) => {
                  const allDone = wex.sets.length > 0 && wex.sets.every((s) => s.done);
                  const someDone = wex.sets.some((s) => s.done);
                  const isActive = idx === focusIdx;
                  return (
                    <button
                      key={wex.id}
                      type="button"
                      className={`gym-focus-pill ${isActive ? "is-active" : ""} ${
                        allDone ? "is-complete" : someDone ? "is-partial" : ""
                      }`}
                      onClick={() => setFocusIdx(idx)}
                    >
                      <span>{idx + 1}</span>
                      {wex.supersetGroup && (
                        <em className="gym-focus-ss-dot">{wex.supersetGroup}</em>
                      )}
                    </button>
                  );
                })}
                <Tooltip content="Yeni hareket ekle" placement="top">
                  <button
                    type="button"
                    className="gym-focus-pill is-add"
                    onClick={() => {
                      setPickerQuery("");
                      setPickerOpen(true);
                    }}
                    aria-label="Hareket ekle"
                  >
                    <Plus size={13} />
                  </button>
                </Tooltip>
              </div>
            </div>

            {/* Spacious Video Stage */}
            {focusedVideoUrl && !focusVideoFailed && videoExpanded && (
              <div className="gym-focus-video-stage">
                <video
                  ref={focusVideoRef}
                  key={focusedVideoUrl}
                  src={focusedVideoUrl}
                  poster={focusedStillUrl ?? undefined}
                  preload="auto"
                  autoPlay
                  loop
                  muted
                  playsInline
                  disablePictureInPicture
                  className="gym-focus-video"
                  onClick={toggleFocusVideoPlayback}
                  onError={() => setFocusVideoFailed(true)}
                />
                <button
                  type="button"
                  className="gym-focus-video-chip is-left"
                  onClick={() => setVideoExpanded(false)}
                >
                  <EyeOff size={12} /> Küçült
                </button>
                <button
                  type="button"
                  className="gym-focus-video-chip is-right"
                  onClick={toggleFocusVideoPlayback}
                >
                  {videoPaused ? <Play size={12} /> : <Pause size={12} />}
                  {videoPaused ? "Oynat" : "Duraklat"}
                </button>
              </div>
            )}

            {/* Focused Exercise Card */}
            <section className="gym-workout-ex-card">
              <div className="gym-workout-ex-head gym-focus-ex-head">
                <button
                  type="button"
                  className="gym-workout-ex-title-btn"
                  onClick={() => openPreview(focusedWex.exerciseId)}
                >
                  <div className="gym-workout-ex-copy">
                    <div className="gym-routine-card-title-wrap">
                      <span className="gym-focus-ex-title">
                        {focusedEx ? capitalizeFirst(focusedEx.n) : focusedWex.exerciseId}
                      </span>
                      {focusedWex.supersetGroup && (
                        <Badge variant="accent">Süperset {focusedWex.supersetGroup}</Badge>
                      )}
                    </div>
                    <span className="gym-workout-ex-sub">
                      {focusedEx
                        ? `${labelTarget(focusedEx.tg)} · ${labelEquipment(focusedEx.eq)}`
                        : "Egzersiz"}
                      {focusedPrevBest
                        ? ` · Önceki en iyi: ${focusedPrevBest.bestWeight} ${unit} × ${focusedPrevBest.bestReps}`
                        : ""}
                    </span>
                  </div>
                </button>

                <div className="gym-workout-ex-actions">
                  {focusedVideoUrl && !focusVideoFailed && !videoExpanded && (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Eye size={13} />}
                      onClick={() => setVideoExpanded(true)}
                    >
                      Video
                    </Button>
                  )}
                  <DropdownMenu
                    align="right"
                    backdrop
                    minWidth={210}
                    trigger={(open) => (
                      <Button
                        variant={open ? "secondary" : "ghost"}
                        size="sm"
                        aria-label="Hareket seçenekleri"
                      >
                        <MoreHorizontal size={15} />
                      </Button>
                    )}
                    sections={[
                      {
                        id: "ex-actions",
                        items: [
                          {
                            id: "swap",
                            label: "Hareketi Değiştir",
                            icon: <ArrowLeftRight size={14} />,
                            onSelect: () => {
                              setSwapQuery("");
                              setSwapTargetWex(focusedWex);
                            }
                          },
                          {
                            id: "superset",
                            label: focusedWex.supersetGroup
                              ? "Süperseti Çöz"
                              : "Sonrakiyle Süperset",
                            icon: <Link2 size={14} />,
                            active: Boolean(focusedWex.supersetGroup),
                            onSelect: () => void handleToggleSuperset(focusIdx)
                          }
                        ]
                      },
                      {
                        id: "ex-danger",
                        items: [
                          {
                            id: "remove",
                            label: "Hareketi Kaldır",
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onSelect: () =>
                              void handleRemoveExercise(
                                focusedWex.id,
                                focusedEx ? capitalizeFirst(focusedEx.n) : focusedWex.exerciseId
                              )
                          }
                        ]
                      }
                    ]}
                  />
                </div>
              </div>

              {renderExerciseSetTable(focusedWex)}
            </section>
          </div>

          {/* PC Right Side Arrow */}
          <button
            type="button"
            className="gym-stage-arrow is-right"
            disabled={focusIdx >= session.exercises.length - 1}
            onClick={() => setFocusIdx((i) => Math.min(session.exercises.length - 1, i + 1))}
            aria-label="Sonraki hareket"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      ) : null}

      {/* Bottom HUD Dock: Left = SÜRE / SET / HACİM · Right = İptal / Bitir */}
      <footer className="gym-live-hud gym-live-bottom-hud">
        <div className="gym-live-hud-progress" aria-hidden="true">
          <div className="gym-live-hud-progress-fill" style={{ width: `${sessionProgressPct}%` }} />
        </div>
        <div className="gym-live-hud-row">
          <div className="gym-live-hud-stats">
            <div className="gym-live-hud-stat">
              <span className="gym-live-hud-lbl">SÜRE</span>
              <span className="gym-live-hud-val is-accent">{formatDurationClock(elapsedSec)}</span>
            </div>
            <div className="gym-live-hud-stat">
              <span className="gym-live-hud-lbl">SET</span>
              <span className="gym-live-hud-val">
                {stats.completedSets}/{stats.totalSets}
              </span>
            </div>
            <div className="gym-live-hud-stat">
              <span className="gym-live-hud-lbl">HACİM</span>
              <span className="gym-live-hud-val">{formatVolume(stats.totalVolume, unit)}</span>
            </div>
            {stats.prCount > 0 && (
              <div className="gym-live-hud-stat">
                <span className="gym-live-hud-lbl">PR</span>
                <span className="gym-live-hud-val is-success">{stats.prCount}</span>
              </div>
            )}
          </div>

          <div className="gym-live-hud-actions">
            <Button variant="ghost" size="sm" onClick={() => void handleCancelWorkout()}>
              İptal
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Flag size={13} />}
              onClick={openFinishModal}
            >
              Bitir
            </Button>
          </div>
        </div>
      </footer>

      {/* Pro Rest Timer Modal (opens automatically when a set is completed) */}
      <Modal
        open={restEndMs !== null}
        onClose={cancelRestTimer}
        title="Dinlenme"
        icon={<Timer size={16} />}
        maxWidth={380}
        footer={
          <div className="gym-rest-modal-footer">
            <div className="gym-rest-modal-adj">
              <Button variant="secondary" size="sm" onClick={() => adjustRestTimer(-15)}>
                -15 sn
              </Button>
              <Button variant="secondary" size="sm" onClick={() => adjustRestTimer(15)}>
                +15 sn
              </Button>
            </div>
            <Button variant="primary" size="sm" onClick={cancelRestTimer}>
              Atla
            </Button>
          </div>
        }
      >
        <div className="gym-rest-modal-body">
          <div className="gym-rest-ring-wrap" role="status" aria-live="polite">
            <svg viewBox="0 0 180 180" className="gym-rest-ring-svg" aria-hidden="true">
              <circle
                cx="90"
                cy="90"
                r={restRingRadius}
                fill="none"
                stroke="var(--border)"
                strokeWidth="7"
              />
              <circle
                cx="90"
                cy="90"
                r={restRingRadius}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={restRingCircumference}
                strokeDashoffset={restRingOffset}
                transform="rotate(-90 90 90)"
                className="gym-rest-ring-fill"
              />
            </svg>
            <div className="gym-rest-ring-center">
              <span className="gym-rest-ring-time">{formatDurationClock(restRemainingSec)}</span>
              <span className="gym-rest-ring-sub">kalan süre</span>
            </div>
          </div>

          {focusedEx && (
            <div className="gym-rest-next-hint">
              <span className="gym-rest-next-lbl">
                {nextUndoneSetIdx >= 0 ? `Sıradaki · Set ${nextUndoneSetIdx + 1}` : "Sonraki harekete hazırlan"}
              </span>
              <strong className="gym-rest-next-name">{capitalizeFirst(focusedEx.n)}</strong>
            </div>
          )}
        </div>
      </Modal>

      {/* Swap Same-Muscle Exercise Modal */}
      <Modal
        open={Boolean(swapTargetWex)}
        onClose={() => setSwapTargetWex(null)}
        title="Hareketi Değiştir (Aynı Hedef Kas)"
        maxWidth={540}
        footer={
          <div className="gym-modal-footer">
            <span className="gym-editor-summary">{swapCandidates.length} alternatif</span>
            <Button variant="secondary" size="sm" onClick={() => setSwapTargetWex(null)}>
              Vazgeç
            </Button>
          </div>
        }
      >
        <div className="gym-editor-stack">
          <Input
            leftAddon={<Search size={14} />}
            placeholder="Alternatif hareket veya ekipman ara (ör: dambıl, makine, kablo)..."
            value={swapQuery}
            onChange={(e) => setSwapQuery(e.target.value)}
          />
          <Scroll mode="box" fadeEdges className="gym-picker-scroll">
            <div className="gym-picker-list">
              {swapCandidates.map((ex) => {
                const thumb = !brokenThumbs[ex.id]
                  ? getExerciseStillUrl(ex.id, mediaBaseUrl)
                  : null;
                return (
                  <div key={ex.id} className="gym-picker-row">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        className="gym-picker-thumb"
                        onError={() => setBrokenThumbs((p) => ({ ...p, [ex.id]: true }))}
                      />
                    ) : (
                      <div className="gym-picker-thumb-fallback" aria-hidden="true">
                        <Dumbbell size={14} strokeWidth={1.6} />
                      </div>
                    )}
                    <div className="gym-picker-copy">
                      <span className="gym-picker-name">{capitalizeFirst(ex.n)}</span>
                      <span className="gym-picker-sub">
                        {labelTarget(ex.tg)} · {labelEquipment(ex.eq)}
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleSwapExercise(ex)}
                    >
                      Seç
                    </Button>
                  </div>
                );
              })}
              {swapCandidates.length === 0 && (
                <div className="gym-editor-empty">Uygun alternatif bulunamadı.</div>
              )}
            </div>
          </Scroll>
        </div>
      </Modal>

      {/* Add Exercise Mid-Workout Modal */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Antrenmana Hareket Ekle"
        maxWidth={560}
        footer={
          <div className="gym-modal-footer">
            <span className="gym-editor-summary">
              {allExercises.length.toLocaleString("tr-TR")} egzersiz
            </span>
            <Button variant="secondary" size="sm" onClick={() => setPickerOpen(false)}>
              Tamam
            </Button>
          </div>
        }
      >
        <div className="gym-editor-stack">
          <Input
            leftAddon={<Search size={14} />}
            rightAddon={
              pickerQuery ? (
                <button
                  type="button"
                  className="search-clear-btn"
                  aria-label="Aramayı temizle"
                  onClick={() => setPickerQuery("")}
                >
                  <X size={12} />
                </button>
              ) : undefined
            }
            placeholder="Hareket ara (ör: bench press, squat, barfiks)..."
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
          />
          <Scroll mode="box" fadeEdges className="gym-picker-scroll">
            <div className="gym-picker-list">
              {pickerResults.map((ex) => {
                const thumb = !brokenThumbs[ex.id]
                  ? getExerciseStillUrl(ex.id, mediaBaseUrl)
                  : null;
                return (
                  <div key={ex.id} className="gym-picker-row">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        className="gym-picker-thumb"
                        onError={() =>
                          setBrokenThumbs((prev) => ({ ...prev, [ex.id]: true }))
                        }
                      />
                    ) : (
                      <div className="gym-picker-thumb-fallback" aria-hidden="true">
                        <Dumbbell size={14} strokeWidth={1.6} />
                      </div>
                    )}
                    <div className="gym-picker-copy">
                      <span className="gym-picker-name">{capitalizeFirst(ex.n)}</span>
                      <span className="gym-picker-sub">
                        {labelTarget(ex.tg)} · {labelEquipment(ex.eq)}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Plus size={13} />}
                      onClick={() => void handleAddExercise(ex)}
                    >
                      Ekle
                    </Button>
                  </div>
                );
              })}
              {pickerResults.length === 0 && (
                <div className="gym-editor-empty">Aramana uygun egzersiz bulunamadı.</div>
              )}
            </div>
          </Scroll>
        </div>
      </Modal>

      {/* Finish Workout Summary Modal */}
      <Modal
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        title="Antrenmanı Tamamla"
        maxWidth={480}
        footer={
          <div className="gym-modal-footer">
            <Button variant="secondary" size="sm" onClick={() => setFinishOpen(false)}>
              Antrenmana Dön
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Check size={14} />}
              onClick={() => void handleFinishConfirm()}
            >
              Kaydet ve Bitir
            </Button>
          </div>
        }
      >
        <div className="gym-ex-detail">
          <div className="gym-ex-meta-grid">
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Süre</span>
              <span className="gym-ex-meta-val is-accent">
                {formatDurationClock(elapsedSec)}
              </span>
            </div>
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Tamamlanan Set</span>
              <span className="gym-ex-meta-val">
                {stats.completedSets} / {stats.totalSets}
              </span>
            </div>
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Toplam Hacim</span>
              <span className="gym-ex-meta-val">{formatVolume(stats.totalVolume, unit)}</span>
            </div>
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Yeni Rekor (PR)</span>
              <span className="gym-ex-meta-val">
                {stats.prCount > 0 ? (
                  <span className="gym-pr-inline">
                    <Flame size={13} /> {stats.prCount} PR
                  </span>
                ) : (
                  "0"
                )}
              </span>
            </div>
          </div>

          {stats.completedSets === 0 && (
            <div className="gym-finish-hint">
              <Sparkles size={14} />
              <span>Henüz işaretlenmiş set yok. İstersen dönüp setleri ✓ ile işaretleyebilirsin.</span>
            </div>
          )}

          <label className="gym-field">
            <span className="gym-field-lbl">Antrenman Adı</span>
            <Input
              value={finishName}
              onChange={(e) => setFinishName(e.target.value)}
              placeholder="Örn: Push — İtiş Günü"
            />
          </label>

          <label className="gym-field">
            <span className="gym-field-lbl">Antrenman Notu (Opsiyonel)</span>
            <Textarea
              rows={3}
              value={finishNote}
              onChange={(e) => setFinishNote(e.target.value)}
              placeholder="Enerji durumu, form notları veya bir sonraki seans hedefi..."
            />
          </label>
        </div>
      </Modal>

      {/* Exercise Video & Instructions Preview Modal */}
      <Modal
        open={Boolean(previewEx)}
        onClose={() => setPreviewEx(null)}
        title={previewEx ? capitalizeFirst(previewEx.n) : ""}
        maxWidth={520}
        footer={
          <div className="gym-modal-footer">
            <span />
            <Button variant="secondary" size="sm" onClick={() => setPreviewEx(null)}>
              Kapat
            </Button>
          </div>
        }
      >
        {previewEx && (
          <div className="gym-ex-detail">
            {previewVideoUrl && !videoFailed ? (
              <div className="gym-modal-video-stage">
                <video
                  key={previewEx.id}
                  src={previewVideoUrl}
                  poster={previewStillUrl ?? undefined}
                  preload="auto"
                  autoPlay
                  loop
                  muted
                  playsInline
                  disablePictureInPicture
                  className="gym-modal-video"
                  onError={() => setVideoFailed(true)}
                />
              </div>
            ) : (
              <div className="gym-modal-video-empty">
                <VideoOff size={22} strokeWidth={1.6} />
                <span>
                  {previewEx.custom
                    ? "Özel egzersiz için video kaydı yok."
                    : "Video önizlemesi Masaüstü uygulamasında yerel diskten anlık oynatılır."}
                </span>
              </div>
            )}

            <div className="gym-ex-meta-grid">
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Hedef Kas</span>
                <span className="gym-ex-meta-val is-accent">{labelTarget(previewEx.tg)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Bölge</span>
                <span className="gym-ex-meta-val">{labelBodyPart(previewEx.bp)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Ekipman</span>
                <span className="gym-ex-meta-val">{labelEquipment(previewEx.eq)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Kategori</span>
                <span className="gym-ex-meta-val">{labelCategory(previewEx.cat)}</span>
              </div>
            </div>

            {previewEx.ins && previewEx.ins.length > 0 && (
              <div className="gym-ex-steps-wrap">
                <span className="gym-ex-section-lbl">YAPILIŞ ADIMLARI</span>
                <ol className="gym-ex-steps">
                  {previewEx.ins.map((step, i) => (
                    <li key={i} className="gym-ex-step">
                      <span className="gym-ex-step-num">{String(i + 1).padStart(2, "0")}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
