import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Coffee,
  Copy,
  Dumbbell,
  Edit3,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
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
  MultiSelect,
  NumberInput,
  Scroll,
  Select,
  Tabs,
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
  cloneTemplateToRoutine,
  createSessionFromRoutine,
  estimateRoutineDurationMin,
  STARTER_ROUTINES
} from "../starterRoutines";
import { defaultWeeklyPlan, gymActions, useGymStore } from "../store";
import {
  getTodayWeekdayKey,
  GYM_WEEKDAYS,
  labelBodyPart,
  labelCategory,
  labelEquipment,
  labelTarget,
  type GymExerciseRaw,
  type GymRoutine,
  type GymRoutineExercise,
  type GymWeekdayKey,
  type GymWeeklyPlan
} from "../types";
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

function collectMuscleTags(
  exercises: GymRoutineExercise[],
  customExercises: GymExerciseRaw[]
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of exercises) {
    const ex = findExerciseInCatalogue(item.exerciseId, customExercises);
    if (!ex) continue;
    const lbl = labelTarget(ex.tg);
    if (!seen.has(lbl)) {
      seen.add(lbl);
      result.push(lbl);
    }
    if (result.length >= 4) break;
  }
  return result;
}

interface WeeklyPresetDef {
  id: string;
  label: string;
  days: Partial<Record<GymWeekdayKey, string>>;
}

const WEEKLY_PRESETS: WeeklyPresetDef[] = [
  {
    id: "ppl-3",
    label: "PPL · 3 Gün (Pzt / Çar / Cum)",
    days: { mon: "tpl-ppl-push", wed: "tpl-ppl-pull", fri: "tpl-ppl-legs" }
  },
  {
    id: "ppl-6",
    label: "PPL · 6 Gün (Pzt – Cmt)",
    days: {
      mon: "tpl-ppl-push",
      tue: "tpl-ppl-pull",
      wed: "tpl-ppl-legs",
      thu: "tpl-ppl-push",
      fri: "tpl-ppl-pull",
      sat: "tpl-ppl-legs"
    }
  },
  {
    id: "ul-4",
    label: "Upper / Lower · 4 Gün",
    days: { mon: "tpl-upper", tue: "tpl-lower", thu: "tpl-upper", fri: "tpl-lower" }
  },
  {
    id: "fb-3",
    label: "Full Body · 3 Gün",
    days: { mon: "tpl-fullbody", wed: "tpl-fullbody", fri: "tpl-fullbody" }
  }
];

const PRESET_SELECT_OPTIONS = [
  ...WEEKLY_PRESETS.map((p) => ({ value: p.id, label: p.label })),
  { value: "__clear", label: "Tüm Haftayı Temizle" }
];

export function GymRoutinesPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { catalogueReady, data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<string>("schedule");
  const [splitFilter, setSplitFilter] = useState<string>("all");

  // Exercise video preview modal
  const [previewEx, setPreviewEx] = useState<GymExerciseRaw | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  // Template editor modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftSplit, setDraftSplit] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftExercises, setDraftExercises] = useState<GymRoutineExercise[]>([]);
  const [pickerQuery, setPickerQuery] = useState("");
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const mediaBaseUrl = data.settings.mediaBaseUrl;
  const todayKey = getTodayWeekdayKey();

  const routineById = useMemo(
    () => new Map(data.routines.map((r) => [r.id, r])),
    [data.routines]
  );

  const daySelectOptions = useMemo(
    () =>
      data.routines.map((r) => ({
        value: r.id,
        label: r.name,
        badge: r.split
      })),
    [data.routines]
  );

  // Live weekly schedule summary + planned muscle volume coverage
  const weekPlanStats = useMemo(() => {
    let activeDays = 0;
    let totalPrograms = 0;
    let totalSets = 0;
    let totalMin = 0;
    const muscleSets = new Map<string, number>();

    for (const wd of GYM_WEEKDAYS) {
      const rids = data.weeklyPlan[wd.key] ?? [];
      const dayRoutines = rids
        .map((id) => routineById.get(id))
        .filter((r): r is GymRoutine => Boolean(r));
      if (dayRoutines.length === 0) continue;
      activeDays += 1;
      totalPrograms += dayRoutines.length;
      for (const rtn of dayRoutines) {
        totalMin += estimateRoutineDurationMin(rtn.exercises);
        for (const item of rtn.exercises) {
          totalSets += item.sets || 0;
          const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
          if (ex) {
            const lbl = labelTarget(ex.tg);
            muscleSets.set(lbl, (muscleSets.get(lbl) ?? 0) + (item.sets || 0));
          }
        }
      }
    }

    const muscles = Array.from(muscleSets.entries())
      .map(([name, sets]) => ({ name, sets }))
      .sort((a, b) => b.sets - a.sets)
      .slice(0, 8);

    return {
      activeDays,
      totalPrograms,
      restDays: 7 - activeDays,
      totalSets,
      totalMin,
      muscles
    };
  }, [data.weeklyPlan, routineById, data.customExercises]);

  const splitOptions = useMemo(() => {
    const splits = Array.from(
      new Set(data.routines.map((r) => r.split).filter(Boolean) as string[])
    );
    return [{ id: "all", label: "Tümü" }, ...splits.map((s) => ({ id: s, label: s }))];
  }, [data.routines]);

  const filteredRoutines = useMemo(() => {
    if (splitFilter === "all") return data.routines;
    return data.routines.filter((r) => r.split === splitFilter);
  }, [data.routines, splitFilter]);

  const missingStarterCount = useMemo(() => {
    const names = new Set(data.routines.map((r) => r.name));
    return STARTER_ROUTINES.filter((t) => !names.has(t.name)).length;
  }, [data.routines]);

  const allExercises = useMemo(() => {
    const base = catalogueReady ? getCachedCatalogue() : [];
    return [...data.customExercises, ...base];
  }, [catalogueReady, data.customExercises]);

  const pickerResults = useMemo(() => {
    const q = normalizeSearch(pickerQuery.trim());
    if (!q) return allExercises.slice(0, 24);
    const matches: GymExerciseRaw[] = [];
    for (const ex of allExercises) {
      const hay = normalizeSearch(
        `${ex.n} ${ex.en ?? ""} ${labelTarget(ex.tg)} ${labelEquipment(ex.eq)}`
      );
      if (hay.includes(q)) {
        matches.push(ex);
        if (matches.length >= 30) break;
      }
    }
    return matches;
  }, [allExercises, pickerQuery]);

  function openPreview(exerciseId: string) {
    const ex = findExerciseInCatalogue(exerciseId, data.customExercises);
    if (!ex) return;
    setVideoFailed(false);
    setPreviewEx(ex);
  }

  function openNewRoutineEditor() {
    setEditingId(null);
    setDraftName("");
    setDraftSplit("");
    setDraftDesc("");
    setDraftExercises([]);
    setPickerQuery("");
    setEditorOpen(true);
  }

  function openEditRoutineEditor(routine: GymRoutine) {
    setEditingId(routine.id);
    setDraftName(routine.name);
    setDraftSplit(routine.split ?? "");
    setDraftDesc(routine.description ?? "");
    setDraftExercises(routine.exercises.map((e) => ({ ...e })));
    setPickerQuery("");
    setEditorOpen(true);
  }

  async function handlePresetSelection(val: string) {
    if (val === "__clear") {
      const ok = await confirm({
        title: "Haftalık Planı Temizle",
        description: "Tüm günler Dinlenme olarak sıfırlanacak (şablonların silinmez). Emin misin?",
        confirmLabel: "Temizle",
        cancelLabel: "Vazgeç",
        danger: true
      });
      if (!ok) return;
      await gymActions.setWeeklyPlan(defaultWeeklyPlan());
      toast({ variant: "info", title: "Haftalık plan temizlendi" });
      return;
    }

    const preset = WEEKLY_PRESETS.find((p) => p.id === val);
    if (!preset) return;

    const nextRoutines = [...data.routines];
    const tplToRoutineId = new Map<string, string>();
    const neededTplIds = Array.from(new Set(Object.values(preset.days).filter(Boolean) as string[]));

    for (const tplId of neededTplIds) {
      const tpl = STARTER_ROUTINES.find((t) => t.id === tplId);
      if (!tpl) continue;
      const existing = nextRoutines.find((r) => r.id === tpl.id || r.name === tpl.name);
      if (existing) {
        tplToRoutineId.set(tplId, existing.id);
      } else {
        const cloned = { ...cloneTemplateToRoutine(tpl), id: tpl.id };
        nextRoutines.unshift(cloned);
        tplToRoutineId.set(tplId, cloned.id);
      }
    }

    const plan: GymWeeklyPlan = defaultWeeklyPlan();
    for (const wd of GYM_WEEKDAYS) {
      const tplId = preset.days[wd.key];
      const mapped = tplId ? tplToRoutineId.get(tplId) : undefined;
      plan[wd.key] = mapped ? [mapped] : [];
    }

    await gymActions.setWeeklyPlan(plan, nextRoutines);
    toast({
      variant: "success",
      title: `${preset.label} uygulandı`,
      description: "İstediğin günü doğrudan sütun içinden değiştirebilirsin."
    });
  }

  async function handleSaveRoutine() {
    const trimmed = draftName.trim();
    if (!trimmed) {
      toast({ variant: "warning", title: "Lütfen şablon için bir ad yaz." });
      return;
    }
    if (draftExercises.length === 0) {
      toast({ variant: "warning", title: "Şablona en az 1 egzersiz eklemelisin." });
      return;
    }

    const now = new Date().toISOString();
    const existing = editingId ? data.routines.find((r) => r.id === editingId) : null;
    const routine: GymRoutine = {
      id: existing ? existing.id : `rtn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      split: draftSplit.trim() || undefined,
      description: draftDesc.trim() || undefined,
      exercises: draftExercises.map((e) => ({
        exerciseId: e.exerciseId,
        sets: Math.max(1, Math.min(20, Number(e.sets) || 3)),
        reps: (e.reps || "8-12").trim(),
        restSec: Math.max(15, Math.min(600, Number(e.restSec) || 90)),
        note: e.note?.trim() || undefined
      })),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };

    await gymActions.saveRoutine(routine);
    setEditorOpen(false);
    toast({
      variant: "success",
      title: existing ? "Şablon güncellendi" : "Yeni şablon kaydedildi",
      description: trimmed
    });
  }

  async function handleDuplicateRoutine(routine: GymRoutine) {
    const now = new Date().toISOString();
    const copy: GymRoutine = {
      ...routine,
      id: `rtn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${routine.name} (Kopya)`,
      exercises: routine.exercises.map((e) => ({ ...e })),
      createdAt: now,
      updatedAt: now
    };
    await gymActions.saveRoutine(copy);
    toast({ variant: "success", title: "Şablon çoğaltıldı", description: copy.name });
  }

  async function handleDeleteRoutine(routine: GymRoutine) {
    const ok = await confirm({
      title: "Şablonu Sil",
      description: `"${routine.name}" silinecek ve haftalık plandaki atamaları kaldırılacak. Emin misin?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteRoutine(routine.id);
    toast({ variant: "info", title: "Şablon silindi", description: routine.name });
  }

  async function handleRestoreStarters() {
    await gymActions.restoreStarterTemplates();
    toast({ variant: "success", title: "Varsayılan şablonlar geri yüklendi" });
  }

  async function handleStartWorkout(routine: GymRoutine) {
    if (data.activeSession) {
      const ok = await confirm({
        title: "Devam Eden Antrenman Var",
        description: `Şu anda "${data.activeSession.name}" oturumu açık. Kapatıp "${routine.name}" ile yeni antrenman başlatılsın mı?`,
        confirmLabel: "Yenisini Başlat",
        cancelLabel: "Vazgeç",
        danger: true
      });
      if (!ok) return;
    }
    const session = createSessionFromRoutine(routine, data.workouts);
    await gymActions.setActiveSession(session);
    toast({
      variant: "success",
      title: "Antrenman başlatıldı",
      description: routine.name
    });
    ctx.navigate("workout");
  }

  function addExerciseToDraft(ex: GymExerciseRaw) {
    setDraftExercises((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        sets: 3,
        reps: "8-12",
        restSec: data.settings.defaultRestSec || 90
      }
    ]);
  }

  function updateDraftExercise(index: number, patch: Partial<GymRoutineExercise>) {
    setDraftExercises((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function moveDraftExercise(index: number, delta: -1 | 1) {
    setDraftExercises((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const moved = next[index];
      if (!moved) return prev;
      next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function removeDraftExercise(index: number) {
    setDraftExercises((prev) => prev.filter((_, idx) => idx !== index));
  }

  const previewVideoUrl = previewEx ? getExerciseVideoUrl(previewEx.id, mediaBaseUrl) : null;

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · PROGRAMLAR"
        title="Haftalık Program"
        description="Haftanın 7 gününü tek panoda planla; şablonlarını dilediğin gibi düzenle, sil veya yenisini oluştur."
        actions={
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus size={14} strokeWidth={2} />}
            onClick={openNewRoutineEditor}
          >
            Yeni Şablon
          </Button>
        }
      />

      {/* Only 2 Clean Tabs: Weekly Plan | Templates */}
      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: "schedule",
            label: "Haftalık Plan",
            badge: `${weekPlanStats.activeDays}/7`
          },
          {
            id: "templates",
            label: "Şablonlar",
            badge: data.routines.length
          }
        ]}
      />

      {/* ===== TAB 1: UNIFIED 7-COLUMN WEEKLY PLANNER BOARD (NO BOX-IN-BOX) ===== */}
      {activeTab === "schedule" && (
        <section className="gym-planner-board">
          {/* Board Header: Live Weekly Load + 1-Click Distribution Select */}
          <div className="gym-planner-head">
            <div className="gym-planner-summary">
              <div className="gym-planner-metrics">
                <strong>{weekPlanStats.activeDays} antrenman</strong>
                <span>·</span>
                <span>{weekPlanStats.restDays} dinlenme</span>
                {weekPlanStats.totalSets > 0 && (
                  <>
                    <span>·</span>
                    <span>{weekPlanStats.totalSets} set</span>
                    <span>·</span>
                    <span>~{weekPlanStats.totalMin} dk/hf</span>
                  </>
                )}
              </div>
              <div className="gym-planner-dots" aria-hidden="true">
                {GYM_WEEKDAYS.map((wd) => {
                  const active = (data.weeklyPlan[wd.key] ?? []).some((id) =>
                    routineById.has(id)
                  );
                  return (
                    <span
                      key={wd.key}
                      className={`gym-planner-seg ${active ? "is-active" : ""} ${
                        wd.key === todayKey ? "is-today" : ""
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="gym-planner-preset-select">
              <Select
                value=""
                options={PRESET_SELECT_OPTIONS}
                placeholder="Hızlı dağılım uygula..."
                backdrop
                onChange={(val) => void handlePresetSelection(val)}
              />
            </div>
          </div>

          {/* 7-Column Unified Hairline Grid */}
          <div className="gym-planner-scroll">
            <div className="gym-planner-cols">
              {GYM_WEEKDAYS.map((day) => {
                const assignedIds = (data.weeklyPlan[day.key] ?? []).filter((id) =>
                  routineById.has(id)
                );
                const dayRoutines = assignedIds
                  .map((id) => routineById.get(id))
                  .filter((r): r is GymRoutine => Boolean(r));
                const isToday = day.key === todayKey;
                const totalExCount = dayRoutines.reduce((a, r) => a + r.exercises.length, 0);
                const estMin = dayRoutines.reduce(
                  (a, r) => a + estimateRoutineDurationMin(r.exercises),
                  0
                );

                return (
                  <div
                    key={day.key}
                    className={`gym-planner-col ${isToday ? "is-today" : ""} ${
                      dayRoutines.length > 0 ? "is-active" : "is-rest"
                    }`}
                  >
                    <div className="gym-planner-col-top">
                      <div className="gym-planner-day-line">
                        <span className="gym-planner-day-name">{day.label}</span>
                        {isToday && <span className="gym-planner-today-dot" title="Bugün" />}
                      </div>
                      <span className="gym-planner-day-sub">
                        {dayRoutines.length > 0
                          ? `${totalExCount} hrk · ~${estMin} dk`
                          : "Dinlenme"}
                      </span>
                    </div>

                    <div className="gym-planner-col-select">
                      <MultiSelect
                        values={assignedIds}
                        options={daySelectOptions}
                        placeholder="Dinlenme"
                        searchPlaceholder="Şablon ara..."
                        backdrop
                        compactLabel
                        selectionUnit="program"
                        onChange={(vals) => void gymActions.setDayPlan(day.key, vals)}
                      />
                    </div>

                    {dayRoutines.length > 0 ? (
                      <>
                        <div className="gym-planner-col-list">
                          {dayRoutines.map((routine, rIdx) => (
                            <div
                              key={routine.id}
                              className={`gym-planner-group ${rIdx > 0 ? "has-divider" : ""}`}
                            >
                              {dayRoutines.length > 1 && (
                                <div className="gym-planner-subhead">
                                  <span className="gym-planner-subhead-name">{routine.name}</span>
                                  <button
                                    type="button"
                                    className="gym-planner-subhead-play"
                                    title={`"${routine.name}" başlat`}
                                    onClick={() => void handleStartWorkout(routine)}
                                  >
                                    <Play size={10} />
                                  </button>
                                </div>
                              )}
                              {routine.exercises.map((item, idx) => {
                                const ex = findExerciseInCatalogue(
                                  item.exerciseId,
                                  data.customExercises
                                );
                                return (
                                  <button
                                    key={`${routine.id}-${item.exerciseId}-${idx}`}
                                    type="button"
                                    className="gym-planner-ex-item"
                                    onClick={() => openPreview(item.exerciseId)}
                                    title="Video ve yapılış önizlemesi"
                                  >
                                    <span className="gym-planner-ex-name">
                                      {ex ? capitalizeFirst(ex.n) : item.exerciseId}
                                    </span>
                                    <span className="gym-planner-ex-spec">
                                      {item.sets}×{item.reps}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>

                        {dayRoutines.length === 1 && dayRoutines[0] && (
                          <div className="gym-planner-col-foot">
                            <Button
                              variant={isToday ? "primary" : "ghost"}
                              size="sm"
                              leftIcon={<Play size={12} />}
                              onClick={() => {
                                const first = dayRoutines[0];
                                if (first) void handleStartWorkout(first);
                              }}
                            >
                              Başlat
                            </Button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="gym-planner-rest-slot">
                        <Coffee size={15} />
                        <span>Toparlanma</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Planned Weekly Muscle Coverage Footer */}
          {weekPlanStats.muscles.length > 0 && (
            <div className="gym-planner-coverage">
              <span className="gym-planner-cov-lbl">HAFTALIK PLANLI KAS HACMİ</span>
              <div className="gym-planner-cov-pills">
                {weekPlanStats.muscles.map((m) => (
                  <span key={m.name} className="gym-planner-cov-pill">
                    {m.name} <strong>{m.sets}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===== TAB 2: UNIFIED TEMPLATES (9 READY-MADE + USER CUSTOM, ALL EDITABLE/DELETABLE) ===== */}
      {activeTab === "templates" && (
        <>
          <div className="gym-split-bar">
            <div className="gym-split-chips">
              {splitOptions.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`gym-split-chip ${splitFilter === f.id ? "is-active" : ""}`}
                  onClick={() => setSplitFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {missingStarterCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw size={13} />}
                onClick={() => void handleRestoreStarters()}
              >
                Varsayılanları Geri Yükle ({missingStarterCount})
              </Button>
            )}
          </div>

          {filteredRoutines.length === 0 ? (
            <EmptyState
              icon={<Layers size={28} strokeWidth={1.6} />}
              title="Şablon bulunamadı"
              description="Yeni bir şablon oluşturabilir veya varsayılan 9 şablonu geri yükleyebilirsin."
              action={
                <div className="gym-tags-row">
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus size={14} />}
                    onClick={openNewRoutineEditor}
                  >
                    Yeni Şablon
                  </Button>
                  {missingStarterCount > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<RotateCcw size={14} />}
                      onClick={() => void handleRestoreStarters()}
                    >
                      Varsayılanları Geri Yükle
                    </Button>
                  )}
                </div>
              }
            />
          ) : (
            <div className="gym-routine-grid">
              {filteredRoutines.map((routine) => {
                const totalSets = routine.exercises.reduce((acc, e) => acc + (e.sets || 0), 0);
                const estMin = estimateRoutineDurationMin(routine.exercises);
                const muscles = collectMuscleTags(routine.exercises, data.customExercises);
                const assignedDays = GYM_WEEKDAYS.filter((d) =>
                  (data.weeklyPlan[d.key] ?? []).includes(routine.id)
                ).map((d) => d.short);

                return (
                  <article key={routine.id} className="gym-routine-card">
                    <div className="gym-routine-card-head">
                      <div className="gym-routine-card-title-wrap">
                        <h3 className="gym-routine-card-title">{routine.name}</h3>
                        {assignedDays.length > 0 ? (
                          <Badge variant="accent">{assignedDays.join(", ")}</Badge>
                        ) : routine.split ? (
                          <Badge variant="neutral">{routine.split}</Badge>
                        ) : null}
                      </div>
                      <div className="gym-routine-meta">
                        <span>{routine.exercises.length} hareket</span>
                        <span>·</span>
                        <span>{totalSets} set</span>
                        <span>·</span>
                        <span className="gym-routine-meta-ico">
                          <Clock size={12} /> ~{estMin} dk
                        </span>
                      </div>
                      {routine.description && (
                        <p className="gym-routine-desc">{routine.description}</p>
                      )}
                      {muscles.length > 0 && (
                        <div className="gym-ex-card-tags">
                          {muscles.map((m) => (
                            <span key={m} className="gym-ex-tag is-target">
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="gym-routine-ex-list">
                      {routine.exercises.map((item, idx) => {
                        const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
                        return (
                          <button
                            key={`${item.exerciseId}-${idx}`}
                            type="button"
                            className="gym-routine-ex-row"
                            onClick={() => openPreview(item.exerciseId)}
                            title="Video ve yapılış önizlemesi"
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
                          </button>
                        );
                      })}
                    </div>

                    <div className="gym-routine-card-foot">
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Play size={13} />}
                        onClick={() => void handleStartWorkout(routine)}
                      >
                        Başlat
                      </Button>
                      <div className="gym-routine-icon-actions">
                        <Tooltip content="Düzenle" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditRoutineEditor(routine)}
                            aria-label="Şablonu düzenle"
                          >
                            <Edit3 size={14} />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Çoğalt" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDuplicateRoutine(routine)}
                            aria-label="Şablonu çoğalt"
                          >
                            <Copy size={14} />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Sil" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDeleteRoutine(routine)}
                            aria-label="Şablonu sil"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </Tooltip>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Template Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? "Şablonu Düzenle" : "Yeni Şablon Oluştur"}
        maxWidth={680}
        footer={
          <div className="gym-modal-footer">
            <span className="gym-editor-summary">
              {draftExercises.length} hareket · ~{estimateRoutineDurationMin(draftExercises)} dk
            </span>
            <div className="gym-tags-row">
              <Button variant="secondary" size="sm" onClick={() => setEditorOpen(false)}>
                Vazgeç
              </Button>
              <Button variant="primary" size="sm" onClick={() => void handleSaveRoutine()}>
                {editingId ? "Değişiklikleri Kaydet" : "Şablonu Kaydet"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="gym-editor-stack">
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Şablon Adı *</span>
              <Input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Örn: Push — İtiş Günü"
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Kategori / Split (Opsiyonel)</span>
              <Input
                value={draftSplit}
                onChange={(e) => setDraftSplit(e.target.value)}
                placeholder="Örn: Push / Pull / Legs"
              />
            </label>
          </div>

          <label className="gym-field">
            <span className="gym-field-lbl">Kısa Açıklama (Opsiyonel)</span>
            <Input
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              placeholder="Örn: Göğüs, ön/yan omuz ve triceps odaklı seans"
            />
          </label>

          <div className="gym-editor-section">
            <div className="gym-ex-section-lbl">ŞABLONDAKİ HAREKETLER ({draftExercises.length})</div>

            {draftExercises.length === 0 ? (
              <div className="gym-editor-empty">
                Aşağıdaki arama kutusundan hareket seçip şablona ekleyebilirsin.
              </div>
            ) : (
              <div className="gym-draft-list">
                {draftExercises.map((item, idx) => {
                  const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
                  return (
                    <div key={`${item.exerciseId}-${idx}`} className="gym-draft-row">
                      <div className="gym-draft-row-top">
                        <span className="gym-routine-ex-idx">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div className="gym-draft-ex-info">
                          <span className="gym-draft-ex-name">
                            {ex ? capitalizeFirst(ex.n) : item.exerciseId}
                          </span>
                          {ex && (
                            <span className="gym-draft-ex-sub">
                              {labelTarget(ex.tg)} · {labelEquipment(ex.eq)}
                            </span>
                          )}
                        </div>
                        <div className="gym-draft-move">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={idx === 0}
                            onClick={() => moveDraftExercise(idx, -1)}
                            aria-label="Yukarı taşı"
                          >
                            <ArrowUp size={13} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={idx === draftExercises.length - 1}
                            onClick={() => moveDraftExercise(idx, 1)}
                            aria-label="Aşağı taşı"
                          >
                            <ArrowDown size={13} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeDraftExercise(idx)}
                            aria-label="Hareketi çıkar"
                          >
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      </div>

                      <div className="gym-draft-inputs">
                        <div className="gym-mini-field">
                          <span>Set</span>
                          <NumberInput
                            min={1}
                            max={20}
                            step={1}
                            value={item.sets}
                            onChange={(val) =>
                              updateDraftExercise(idx, { sets: Math.max(1, Math.round(val)) })
                            }
                          />
                        </div>
                        <label className="gym-mini-field">
                          <span>Tekrar</span>
                          <Input
                            value={item.reps}
                            onChange={(e) => updateDraftExercise(idx, { reps: e.target.value })}
                            placeholder="8-12"
                          />
                        </label>
                        <div className="gym-mini-field">
                          <span>Dinlenme</span>
                          <NumberInput
                            min={15}
                            max={600}
                            step={15}
                            suffix="sn"
                            value={item.restSec}
                            onChange={(val) =>
                              updateDraftExercise(idx, { restSec: Math.max(15, Math.round(val)) })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="gym-editor-section">
            <div className="gym-ex-section-lbl">HAREKET EKLE (6.554 EGZERSİZ)</div>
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
              placeholder="Hareket ara (ör: bench press, squat, barfiks, lat pulldown)..."
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
            />
            <Scroll mode="box" fadeEdges className="gym-picker-scroll">
              <div className="gym-picker-list">
                {pickerResults.map((ex) => {
                  const thumb = !brokenThumbs[ex.id]
                    ? getExerciseStillUrl(ex.id, mediaBaseUrl)
                    : null;
                  const alreadyCount = draftExercises.filter((d) => d.exerciseId === ex.id).length;
                  return (
                    <div key={ex.id} className="gym-picker-row">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          loading="lazy"
                          className="gym-picker-thumb"
                          onError={() => setBrokenThumbs((prev) => ({ ...prev, [ex.id]: true }))}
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
                        variant={alreadyCount > 0 ? "secondary" : "ghost"}
                        size="sm"
                        leftIcon={<Plus size={13} />}
                        onClick={() => addExerciseToDraft(ex)}
                      >
                        {alreadyCount > 0 ? `Eklendi (${alreadyCount})` : "Ekle"}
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
                    : "Video önizlemesi şu an yüklenemedi."}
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
