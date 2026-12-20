import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Dumbbell,
  Flag,
  Flame,
  Minus,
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

  // Quick-launch selector when no active session
  const [selectedLaunchId, setSelectedLaunchId] = useState("");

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

  // Rest countdown timer (timestamp-based for sleep/background accuracy)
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
  }, [restEndMs, toast]);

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
    setPickerOpen(true);
  }

  async function handleStartFromRoutine(routine: GymRoutine) {
    const next = createSessionFromRoutine(routine, data.workouts);
    await gymActions.setActiveSession(next);
    toast({ variant: "success", title: "Antrenman başladı", description: routine.name });
  }

  async function handleLaunchSelected() {
    if (!selectedLaunchId) {
      toast({ variant: "warning", title: "Önce bir program veya şablon seç." });
      return;
    }
    if (selectedLaunchId.startsWith("rtn:")) {
      const id = selectedLaunchId.slice(4);
      const found = data.routines.find((r) => r.id === id);
      if (found) await handleStartFromRoutine(found);
      return;
    }
    if (selectedLaunchId.startsWith("tpl:")) {
      const id = selectedLaunchId.slice(4);
      const tpl = STARTER_ROUTINES.find((t) => t.id === id);
      if (tpl) {
        const next = createSessionFromRoutine(
          { id: tpl.id, name: tpl.name, exercises: tpl.exercises },
          data.workouts
        );
        await gymActions.setActiveSession(next);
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
    await updateSession((cur) => ({
      ...cur,
      exercises: [...cur.exercises, newBlock]
    }));
    toast({
      variant: "success",
      title: "Hareket eklendi",
      description: capitalizeFirst(ex.n)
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
    ctx.navigate("history");
  }

  function openPreview(exerciseId: string) {
    const ex = findExerciseInCatalogue(exerciseId, data.customExercises);
    if (!ex) return;
    setVideoFailed(false);
    setPreviewEx(ex);
  }

  const previewVideoUrl = previewEx ? getExerciseVideoUrl(previewEx.id, mediaBaseUrl) : null;

  /* ===== NO ACTIVE SESSION VIEW ===== */
  if (!session) {
    return (
      <div className="gym-page">
        <Card
          variant="header"
          kicker="SPOR STÜDYOSU · CANLI ANTRENMAN"
          title="Canlı Antrenman"
          description="Bir program seçip başla veya boş antrenman aç. Set tamamladıkça dinlenme sayacı otomatik çalışır."
          actions={
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus size={14} strokeWidth={2} />}
              onClick={() => void handleStartEmptyWorkout()}
            >
              Boş Antrenman
            </Button>
          }
        />

        {/* Frameless Quick-Launch Select Bar */}
        <div className="gym-workout-launch-bar">
          <div className="gym-workout-launch-select">
            <Select
              value={selectedLaunchId}
              options={launchOptions}
              placeholder="Program veya hazır şablon seç..."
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

        {/* User's Saved Routines */}
        {data.routines.length > 0 && (
          <>
            <div className="gym-results-meta">
              <span>PROGRAMLARIM ({data.routines.length})</span>
              <Button variant="ghost" size="sm" onClick={() => ctx.navigate("routines")}>
                Düzenle
              </Button>
            </div>
            <div className="gym-launch-grid">
              {data.routines.map((routine) => {
                const totalSets = routine.exercises.reduce((a, e) => a + e.sets, 0);
                const estMin = estimateRoutineDurationMin(routine.exercises);
                return (
                  <div key={routine.id} className="gym-launch-card">
                    <div className="gym-launch-card-copy">
                      <div className="gym-routine-card-title-wrap">
                        <span className="gym-routine-card-title">{routine.name}</span>
                        {routine.split && <Badge variant="neutral">{routine.split}</Badge>}
                      </div>
                      <span className="gym-routine-meta">
                        {routine.exercises.length} hareket · {totalSets} set · ~{estMin} dk
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Play size={13} />}
                      onClick={() => void handleStartFromRoutine(routine)}
                    >
                      Başlat
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  }

  /* ===== ACTIVE SESSION VIEW ===== */
  const restPct =
    restEndMs !== null && restTotalSec > 0
      ? Math.max(0, Math.min(100, (restRemainingSec / restTotalSec) * 100))
      : 0;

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
              size="md"
              leftIcon={<Flag size={14} />}
              onClick={openFinishModal}
            >
              Bitir
            </Button>
          </div>
        }
      />

      {/* Rest Timer: Sticky when running, frameless minimal presets when idle */}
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

      {/* Active Exercises */}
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
      ) : (
        <div className="gym-workout-list">
          {session.exercises.map((wex, exIdx) => {
            const ex = findExerciseInCatalogue(wex.exerciseId, data.customExercises);
            const title = ex ? capitalizeFirst(ex.n) : wex.exerciseId;
            const prevBest = bestMap.get(wex.exerciseId);
            const restValue = REST_OPTIONS.some((o) => Number(o.value) === wex.restSec)
              ? String(wex.restSec)
              : "90";

            return (
              <section key={wex.id} className="gym-workout-ex-card">
                <div className="gym-workout-ex-head">
                  <button
                    type="button"
                    className="gym-workout-ex-title-btn"
                    onClick={() => openPreview(wex.exerciseId)}
                    title="Video ve yapılış adımlarını gör"
                  >
                    <span className="gym-routine-ex-idx">
                      {String(exIdx + 1).padStart(2, "0")}
                    </span>
                    <div className="gym-workout-ex-copy">
                      <span className="gym-workout-ex-title">{title}</span>
                      <span className="gym-workout-ex-sub">
                        {ex ? labelTarget(ex.tg) : "Egzersiz"}
                        {prevBest
                          ? ` · Önceki en iyi: ${prevBest.bestWeight} ${unit} × ${prevBest.bestReps}`
                          : ""}
                      </span>
                    </div>
                  </button>

                  <div className="gym-workout-ex-actions">
                    <div className="gym-rest-select-wrap">
                      <Select
                        value={restValue}
                        options={REST_OPTIONS}
                        backdrop
                        onChange={(val) => handleChangeRest(wex.id, Number(val) || 90)}
                      />
                    </div>
                    <Tooltip content="Hareketi kaldır" placement="top">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleRemoveExercise(wex.id, title)}
                        aria-label="Hareketi kaldır"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </Tooltip>
                  </div>
                </div>

                {/* Sets Grid using @malik/ui Input controls */}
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
                      set.weight > 0 && set.reps > 0
                        ? estimateOneRepMax(set.weight, set.reps)
                        : 0;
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
                              set.kind === "warmup"
                                ? "is-warmup"
                                : set.kind === "drop"
                                  ? "is-drop"
                                  : ""
                            }`}
                            onClick={() =>
                              handleUpdateSet(wex.id, set.id, { kind: cycleSetKind(set.kind) })
                            }
                          >
                            {setKindLabel(set.kind, setIdx)}
                          </button>
                        </Tooltip>

                        <div className="gym-set-ui-input">
                          <Input
                            size="sm"
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step={2.5}
                            value={set.weight === 0 ? "" : String(set.weight)}
                            placeholder="0"
                            aria-label={`Set ${setIdx + 1} ağırlık`}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed = raw === "" ? 0 : Math.max(0, Number(raw) || 0);
                              handleUpdateSet(wex.id, set.id, { weight: parsed });
                            }}
                          />
                        </div>

                        <div className="gym-set-ui-input">
                          <Input
                            size="sm"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={1}
                            value={set.reps === 0 ? "" : String(set.reps)}
                            placeholder="0"
                            aria-label={`Set ${setIdx + 1} tekrar`}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed =
                                raw === "" ? 0 : Math.max(0, Math.round(Number(raw) || 0));
                              handleUpdateSet(wex.id, set.id, { reps: parsed });
                            }}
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
              </section>
            );
          })}
        </div>
      )}

      {/* Bottom Add Exercise Bar */}
      <div className="gym-workout-bottom-bar">
        <Button
          variant="secondary"
          size="md"
          leftIcon={<Plus size={14} />}
          onClick={() => {
            setPickerQuery("");
            setPickerOpen(true);
          }}
        >
          Antrenmana Hareket Ekle
        </Button>
      </div>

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
