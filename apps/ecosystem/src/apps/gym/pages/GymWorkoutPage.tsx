import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Dumbbell,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Link2,
  Minus,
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
  Card,
  EmptyState,
  Input,
  Modal,
  NumberInput,
  Scroll,
  Select,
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
  estimateRoutineDurationMin,
  STARTER_ROUTINES
} from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import {
  getTodayWeekdayKey,
  GYM_WEEKDAYS,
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

const REST_OPTIONS = [
  { value: "45", label: "45 sn" },
  { value: "60", label: "60 sn" },
  { value: "90", label: "90 sn" },
  { value: "120", label: "120 sn" },
  { value: "150", label: "150 sn" },
  { value: "180", label: "180 sn" }
];

const QUICK_REST_PRESETS = [60, 90, 120, 180];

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

  const [selectedLaunchId, setSelectedLaunchId] = useState("");
  const [showOtherPicker, setShowOtherPicker] = useState(false);

  const todayKey = getTodayWeekdayKey();
  const todayWeekday = GYM_WEEKDAYS.find((d) => d.key === todayKey);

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

  const routineById = useMemo(
    () => new Map(data.routines.map((r) => [r.id, r])),
    [data.routines]
  );

  const todayRoutines = useMemo(
    () =>
      (data.weeklyPlan[todayKey] ?? [])
        .map((id) => routineById.get(id))
        .filter((r): r is GymRoutine => Boolean(r)),
    [data.weeklyPlan, todayKey, routineById]
  );

  const todayRoutine = todayRoutines[0] ?? null;

  const hasWeeklyPlan = useMemo(
    () =>
      Object.values(data.weeklyPlan).some((ids) =>
        ids.some((rid) => routineById.has(rid))
      ),
    [data.weeklyPlan, routineById]
  );

  const nextScheduled = useMemo(() => {
    if (!hasWeeklyPlan) return null;
    const todayIdx = GYM_WEEKDAYS.findIndex((d) => d.key === todayKey);
    for (let offset = 1; offset <= 7; offset++) {
      const wd = GYM_WEEKDAYS[(todayIdx + offset) % 7];
      if (!wd) continue;
      const firstRtn = (data.weeklyPlan[wd.key] ?? [])
        .map((id) => routineById.get(id))
        .find((r): r is GymRoutine => Boolean(r));
      if (firstRtn) return { dayLabel: wd.label, routine: firstRtn };
    }
    return null;
  }, [hasWeeklyPlan, todayKey, data.weeklyPlan, routineById]);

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

  const launchOptions = useMemo(() => {
    const mine = data.routines.map((r) => ({
      value: `rtn:${r.id}`,
      label: r.name,
      description: `${r.exercises.length} hareket · ~${estimateRoutineDurationMin(r.exercises)} dk`,
      badge: "Programım"
    }));
    const starters = STARTER_ROUTINES.map((t) => ({
      value: `tpl:${t.id}`,
      label: t.name,
      description: `${t.exercises.length} hareket · ~${t.durationMin} dk`,
      badge: t.split
    }));
    return [...mine, ...starters];
  }, [data.routines]);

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

  async function handleLaunchSelected() {
    if (!selectedLaunchId) {
      toast({ variant: "warning", title: "Önce bir program veya şablon seç." });
      return;
    }
    if (selectedLaunchId.startsWith("rtn:")) {
      const found = data.routines.find((r) => r.id === selectedLaunchId.slice(4));
      if (found) await handleStartFromRoutine(found);
      return;
    }
    if (selectedLaunchId.startsWith("tpl:")) {
      const tpl = STARTER_ROUTINES.find((t) => t.id === selectedLaunchId.slice(4));
      if (tpl) {
        const next = createSessionFromRoutine(
          { id: tpl.id, name: tpl.name, exercises: tpl.exercises },
          data.workouts
        );
        await gymActions.setActiveSession(next);
        setFocusIdx(0);
        toast({ variant: "success", title: "Antrenman başladı", description: tpl.name });
      }
    }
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

  /* ===== NO ACTIVE SESSION VIEW (TODAY-FOCUSED) ===== */
  if (!session) {
    const completedRoutineIdsToday = new Set(
      todayCompletedWorkouts.map((w) => w.routineId).filter(Boolean) as string[]
    );
    const remainingTodayRoutines = todayRoutines.filter(
      (r) => !completedRoutineIdsToday.has(r.id)
    );
    const doneToday =
      todayRoutines.length > 0
        ? remainingTodayRoutines.length === 0
        : todayCompletedWorkouts.length > 0;
    const todayLabel = todayWeekday?.label ?? "Bugün";

    return (
      <div className="gym-page">
        <Card
          variant="header"
          kicker={`CANLI ANTRENMAN · ${todayLabel.toLocaleUpperCase("tr-TR")}`}
          title={
            doneToday
              ? "Bugünün Antrenmanı Tamamlandı"
              : todayRoutines.length > 1
                ? `Bugün ${todayRoutines.length} Antrenman Var`
                : todayRoutine
                  ? todayRoutine.name
                  : hasWeeklyPlan
                    ? "Bugün Dinlenme Günü"
                    : "Canlı Antrenman"
          }
          description={
            doneToday
              ? `Bugün ${todayCompletedWorkouts.length} antrenman kaydettin. Harika iş!`
              : todayRoutines.length > 1
                ? `${remainingTodayRoutines.length} / ${todayRoutines.length} seans bekliyor · İstediğinle başla`
                : todayRoutine
                  ? `${todayRoutine.exercises.length} hareket · ${todayRoutine.exercises.reduce((a, e) => a + e.sets, 0)} set · ~${estimateRoutineDurationMin(todayRoutine.exercises)} dk`
                  : hasWeeklyPlan && nextScheduled
                    ? `Sıradaki planlı antrenman: ${nextScheduled.dayLabel} (${nextScheduled.routine.name})`
                    : "Haftalık planını kurduğunda bugünkü antrenmanın burada tek tıkla hazır gelir."
          }
          actions={
            <div className="gym-tags-row">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowOtherPicker((v) => !v)}
              >
                {showOtherPicker ? "Seçiciyi Gizle" : "Farklı Program"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Plus size={14} />}
                onClick={() => void handleStartEmptyWorkout()}
              >
                Boş Başlat
              </Button>
            </div>
          }
        />

        {/* Optional on-demand routine/template switcher (hidden by default to keep screen ultra-clean) */}
        {showOtherPicker && (
          <div className="gym-workout-launch-bar">
            <div className="gym-workout-launch-select">
              <Select
                value={selectedLaunchId}
                options={launchOptions}
                placeholder="Başka bir rutin veya şablon seç..."
                searchable
                backdrop
                searchPlaceholder="Program ara..."
                onChange={setSelectedLaunchId}
              />
            </div>
            <Button
              variant="primary"
              size="md"
              leftIcon={<Play size={13} />}
              disabled={!selectedLaunchId}
              onClick={() => void handleLaunchSelected()}
            >
              Başlat
            </Button>
          </div>
        )}

        {/* STATE A: Today's workout(s) already completed */}
        {doneToday ? (
          <section className="gym-panel">
            <div className="gym-panel-body gym-done-today-body">
              <div className="gym-done-today-head">
                <div className="gym-done-today-ico">
                  <CheckCircle2 size={22} strokeWidth={2} />
                </div>
                <div>
                  <h2 className="gym-panel-title">Bugünkü hedef tamamlandı</h2>
                  <p className="gym-panel-desc">
                    {nextScheduled
                      ? `Sıradaki planlı gün: ${nextScheduled.dayLabel} · ${nextScheduled.routine.name}`
                      : "Dinlen, iyi beslen ve toparlan."}
                  </p>
                </div>
              </div>

              <div className="gym-recent-list gym-done-today-list">
                {todayCompletedWorkouts.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className="gym-recent-row"
                    onClick={() => ctx.navigate("stats")}
                  >
                    <div className="gym-recent-left">
                      <div className="gym-recent-ico">
                        <Dumbbell size={14} strokeWidth={1.7} />
                      </div>
                      <div className="gym-recent-copy">
                        <span className="gym-recent-title">{w.name}</span>
                        <span className="gym-recent-sub">
                          {formatDurationClock(w.durationSec)} · {w.totalSets} set
                        </span>
                      </div>
                    </div>
                    <div className="gym-recent-right">
                      {w.prCount > 0 && (
                        <span className="gym-pr-pill">
                          <Trophy size={11} /> {w.prCount} PR
                        </span>
                      )}
                      <span className="gym-recent-vol">{formatVolume(w.totalVolume, unit)}</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="gym-tags-row">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => ctx.navigate("stats")}
                >
                  İstatistikleri Gör
                </Button>
                {todayRoutine && (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Play size={13} />}
                    onClick={() => void handleStartFromRoutine(todayRoutine)}
                  >
                    Tekrar Başlat
                  </Button>
                )}
              </div>
            </div>
          </section>
        ) : todayRoutines.length > 1 ? (
          /* STATE B-MULTI: Multiple scheduled routines today — let user pick which one to start */
          <div className="gym-today-multi-grid">
            {todayRoutines.map((rtn) => {
              const isDone = completedRoutineIdsToday.has(rtn.id);
              return (
                <section key={rtn.id} className="gym-panel">
                  <div className="gym-panel-head">
                    <div>
                      <div className="gym-routine-card-title-wrap">
                        <h2 className="gym-panel-title">{rtn.name}</h2>
                        {isDone ? (
                          <Badge variant="success">Tamamlandı</Badge>
                        ) : rtn.split ? (
                          <Badge variant="neutral">{rtn.split}</Badge>
                        ) : null}
                      </div>
                      <p className="gym-panel-desc">
                        <Clock size={11} style={{ verticalAlign: "-1px" }} /> ~
                        {estimateRoutineDurationMin(rtn.exercises)} dk · {rtn.exercises.length}{" "}
                        hareket · {rtn.exercises.reduce((a, e) => a + e.sets, 0)} set
                      </p>
                    </div>
                    <Button
                      variant={isDone ? "ghost" : "primary"}
                      size="sm"
                      leftIcon={<Play size={13} />}
                      onClick={() => void handleStartFromRoutine(rtn)}
                    >
                      {isDone ? "Tekrar" : "Başlat"}
                    </Button>
                  </div>

                  <div className="gym-dash-ex-grid">
                    {rtn.exercises.map((item, idx) => {
                      const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
                      return (
                        <div key={`${rtn.id}-${item.exerciseId}-${idx}`} className="gym-dash-ex-item">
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
              );
            })}
          </div>
        ) : todayRoutine ? (
          /* STATE B: Today has a scheduled routine waiting to start */
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <div className="gym-routine-card-title-wrap">
                  <h2 className="gym-panel-title">{todayRoutine.name}</h2>
                  {todayRoutine.split && <Badge variant="neutral">{todayRoutine.split}</Badge>}
                </div>
                <p className="gym-panel-desc">
                  <Clock size={11} style={{ verticalAlign: "-1px" }} /> ~
                  {estimateRoutineDurationMin(todayRoutine.exercises)} dk ·{" "}
                  {todayRoutine.exercises.length} hareket ·{" "}
                  {todayRoutine.exercises.reduce((a, e) => a + e.sets, 0)} set
                </p>
              </div>
              <Button
                variant="primary"
                size="md"
                leftIcon={<Play size={14} />}
                onClick={() => void handleStartFromRoutine(todayRoutine)}
              >
                Antrenmanı Başlat
              </Button>
            </div>

            <div className="gym-dash-ex-grid">
              {todayRoutine.exercises.map((item, idx) => {
                const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
                return (
                  <div key={`${item.exerciseId}-${idx}`} className="gym-dash-ex-item">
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
        ) : hasWeeklyPlan ? (
          /* STATE C: Weekly plan exists, today is a rest day */
          <section className="gym-panel">
            <div className="gym-panel-body gym-rest-day-banner">
              <div className="gym-rest-day-left">
                <div className="gym-recent-ico">
                  <Coffee size={17} strokeWidth={1.7} />
                </div>
                <div>
                  <h2 className="gym-panel-title">Bugün dinlenme günü</h2>
                  <p className="gym-panel-desc">
                    {nextScheduled
                      ? `Planına göre sıradaki seans ${nextScheduled.dayLabel} günü (${nextScheduled.routine.name}). İstersen yukarıdan farklı bir program seçip yine de başlayabilirsin.`
                      : "Planına göre bugün dinleniyorsun."}
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => ctx.navigate("routines")}
              >
                Planı Düzenle
              </Button>
            </div>
          </section>
        ) : (
          /* STATE D: No weekly plan set up yet */
          <EmptyState
            icon={<CalendarDays size={28} strokeWidth={1.6} />}
            title="Bugün için planlı antrenman yok"
            description="Haftalık planını kurduğunda hangi gün ne çalışacağın burada tek tıkla hazır bekler."
            action={
              <div className="gym-tags-row">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<CalendarDays size={14} />}
                  onClick={() => ctx.navigate("routines")}
                >
                  Haftalık Planı Kur
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowOtherPicker(true)}
                >
                  Program Seç
                </Button>
              </div>
            }
          />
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
  const focusedPrevBest = focusedWex ? bestMap.get(focusedWex.exerciseId) : undefined;
  const focusedRestVal =
    focusedWex && REST_OPTIONS.some((o) => Number(o.value) === focusedWex.restSec)
      ? String(focusedWex.restSec)
      : "90";

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="CANLI ANTRENMAN"
        title={session.name}
        description={
          <span className="gym-live-summary-line">
            <span className="gym-live-clock">{formatDurationClock(elapsedSec)}</span>
            <span>·</span>
            <span>
              {stats.completedSets} / {stats.totalSets} set
            </span>
            <span>·</span>
            <span>{formatVolume(stats.totalVolume, unit)}</span>
            {stats.prCount > 0 && (
              <>
                <span>·</span>
                <span className="gym-live-pr-text">{stats.prCount} PR</span>
              </>
            )}
          </span>
        }
        actions={
          <div className="gym-tags-row">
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
        }
      />

      {/* Rest Timer Bar */}
      {restEndMs !== null ? (
        <div className="gym-rest-bar is-running" role="status" aria-live="polite">
          <div className="gym-rest-top">
            <div className="gym-rest-left">
              <Timer size={15} className="gym-rest-ico" />
              <span className="gym-rest-lbl">Dinlenme</span>
              <span className="gym-rest-clock">{formatDurationClock(restRemainingSec)}</span>
            </div>
            <div className="gym-rest-controls">
              <Button variant="secondary" size="sm" onClick={() => adjustRestTimer(-15)}>
                -15s
              </Button>
              <Button variant="secondary" size="sm" onClick={() => adjustRestTimer(15)}>
                +15s
              </Button>
              <Button variant="ghost" size="sm" onClick={cancelRestTimer} aria-label="Sayacı kapat">
                <X size={14} />
              </Button>
            </div>
          </div>
          <div className="gym-rest-track">
            <div className="gym-rest-fill" style={{ width: `${restPct}%` }} />
          </div>
        </div>
      ) : (
        <div className="gym-rest-inline">
          <span className="gym-rest-inline-lbl">
            <Timer size={13} /> Dinlenme Sayacı
          </span>
          <div className="gym-rest-controls">
            {QUICK_REST_PRESETS.map((sec) => (
              <Button key={sec} variant="ghost" size="sm" onClick={() => startRestTimer(sec)}>
                {sec}s
              </Button>
            ))}
          </div>
        </div>
      )}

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
        /* ===== FOCUS MODE (Single Exercise, Spacious, Animated Video Stage) ===== */
        <div className="gym-focus-shell">
          {/* Numbered Stepper Pills */}
          <div className="gym-focus-stepper">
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

            <div className="gym-focus-arrows">
              <Button
                variant="ghost"
                size="sm"
                disabled={focusIdx <= 0}
                onClick={() => setFocusIdx((i) => Math.max(0, i - 1))}
                aria-label="Önceki hareket"
              >
                <ChevronLeft size={15} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={focusIdx >= session.exercises.length - 1}
                onClick={() => setFocusIdx((i) => Math.min(session.exercises.length - 1, i + 1))}
                aria-label="Sonraki hareket"
              >
                <ChevronRight size={15} />
              </Button>
            </div>
          </div>

          {/* Spacious Video Stage */}
          {focusedVideoUrl && !focusVideoFailed && videoExpanded && (
            <div className="gym-focus-video-stage">
              <video
                ref={focusVideoRef}
                key={focusedVideoUrl}
                src={focusedVideoUrl}
                autoPlay
                loop
                muted
                playsInline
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
                <Tooltip content="Aynı kası çalıştıran alternatifle değiştir (Swap)" placement="top">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<ArrowLeftRight size={13} />}
                    onClick={() => {
                      setSwapQuery("");
                      setSwapTargetWex(focusedWex);
                    }}
                  >
                    Değiştir
                  </Button>
                </Tooltip>
                <Tooltip
                  content={
                    focusedWex.supersetGroup
                      ? "Süperset bağlantısını çöz"
                      : "Sonraki hareketle süperset yap"
                  }
                  placement="top"
                >
                  <Button
                    variant={focusedWex.supersetGroup ? "primary" : "ghost"}
                    size="sm"
                    onClick={() => void handleToggleSuperset(focusIdx)}
                    aria-label="Süperset bağla"
                  >
                    <Link2 size={14} />
                  </Button>
                </Tooltip>
                <div className="gym-rest-select-wrap">
                  <Select
                    value={focusedRestVal}
                    options={REST_OPTIONS}
                    backdrop
                    onChange={(val) => handleChangeRest(focusedWex.id, Number(val) || 90)}
                  />
                </div>
                <Tooltip content="Hareketi kaldır" placement="top">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void handleRemoveExercise(
                        focusedWex.id,
                        focusedEx ? capitalizeFirst(focusedEx.n) : focusedWex.exerciseId
                      )
                    }
                    aria-label="Hareketi kaldır"
                  >
                    <Trash2 size={14} />
                  </Button>
                </Tooltip>
              </div>
            </div>

            {renderExerciseSetTable(focusedWex)}
          </section>

          {/* Bottom Prev / Next Bar */}
          <div className="gym-focus-nav-foot">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ChevronLeft size={14} />}
              disabled={focusIdx <= 0}
              onClick={() => setFocusIdx((i) => Math.max(0, i - 1))}
            >
              Önceki Hareket
            </Button>
            {focusIdx < session.exercises.length - 1 ? (
              <Button
                variant="primary"
                size="sm"
                rightIcon={<ChevronRight size={14} />}
                onClick={() => setFocusIdx((i) => Math.min(session.exercises.length - 1, i + 1))}
              >
                Sonraki Hareket
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Flag size={13} />}
                onClick={openFinishModal}
              >
                Antrenmanı Bitir
              </Button>
            )}
          </div>
        </div>
      ) : null}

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
                  autoPlay
                  loop
                  muted
                  playsInline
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
