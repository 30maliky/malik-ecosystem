import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Copy,
  Dumbbell,
  Edit3,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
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
  STARTER_ROUTINES,
  type GymStarterTemplate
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

const SPLIT_FILTERS = [
  { id: "all", label: "Tümü" },
  { id: "Push / Pull / Legs", label: "PPL" },
  { id: "Upper / Lower", label: "Upper / Lower" },
  { id: "Full Body", label: "Full Body" },
  { id: "Güç (5×5)", label: "5×5 Güç" },
  { id: "Ev / Dambıl", label: "Ev / Dambıl" },
  { id: "Vücut Ağırlığı", label: "Vücut Ağırlığı" }
];

interface WeeklyPresetDef {
  id: string;
  label: string;
  days: Partial<Record<GymWeekdayKey, string>>; // weekday -> starter template ID
}

const WEEKLY_PRESETS: WeeklyPresetDef[] = [
  {
    id: "ppl-3",
    label: "PPL · 3 Gün",
    days: { mon: "tpl-ppl-push", wed: "tpl-ppl-pull", fri: "tpl-ppl-legs" }
  },
  {
    id: "ppl-6",
    label: "PPL · 6 Gün",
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

export function GymRoutinesPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { catalogueReady, data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<string>("schedule");
  const [splitFilter, setSplitFilter] = useState<string>("all");
  const [addedTplIds, setAddedTplIds] = useState<Record<string, boolean>>({});

  // Exercise video preview modal
  const [previewEx, setPreviewEx] = useState<GymExerciseRaw | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  // Routine editor modal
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
    () => [
      { value: "__rest", label: "Dinlenme Günü" },
      ...data.routines.map((r) => ({
        value: r.id,
        label: r.name,
        badge: r.split
      }))
    ],
    [data.routines]
  );

  const scheduledDaysCount = useMemo(
    () => Object.values(data.weeklyPlan).filter((id) => Boolean(id && routineById.has(id))).length,
    [data.weeklyPlan, routineById]
  );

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

  const filteredTemplates = useMemo(() => {
    if (splitFilter === "all") return STARTER_ROUTINES;
    return STARTER_ROUTINES.filter((t) => t.split === splitFilter);
  }, [splitFilter]);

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

  async function handleApplyWeeklyPreset(preset: WeeklyPresetDef) {
    const nextRoutines = [...data.routines];
    const tplToRoutineId = new Map<string, string>();

    const neededTplIds = Array.from(new Set(Object.values(preset.days).filter(Boolean) as string[]));
    for (const tplId of neededTplIds) {
      const tpl = STARTER_ROUTINES.find((t) => t.id === tplId);
      if (!tpl) continue;
      // Reuse existing routine with same name if user already added it
      const existing = nextRoutines.find((r) => r.name === tpl.name);
      if (existing) {
        tplToRoutineId.set(tplId, existing.id);
      } else {
        const cloned = cloneTemplateToRoutine(tpl);
        nextRoutines.unshift(cloned);
        tplToRoutineId.set(tplId, cloned.id);
      }
    }

    const plan: GymWeeklyPlan = defaultWeeklyPlan();
    for (const wd of GYM_WEEKDAYS) {
      const tplId = preset.days[wd.key];
      plan[wd.key] = tplId ? tplToRoutineId.get(tplId) ?? null : null;
    }

    await gymActions.setWeeklyPlan(plan, nextRoutines);
    toast({
      variant: "success",
      title: `${preset.label} haftalık plana uygulandı`,
      description: "İstediğin günü tek tıkla değiştirebilirsin."
    });
  }

  async function handleClearWeeklyPlan() {
    const ok = await confirm({
      title: "Haftalık Planı Temizle",
      description: "Tüm günler Dinlenme Günü olarak sıfırlanacak (rutinlerin silinmez). Emin misin?",
      confirmLabel: "Temizle",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.setWeeklyPlan(defaultWeeklyPlan());
    toast({ variant: "info", title: "Haftalık plan temizlendi" });
  }

  async function handleSaveRoutine() {
    const trimmed = draftName.trim();
    if (!trimmed) {
      toast({ variant: "warning", title: "Lütfen rutin için bir ad yaz." });
      return;
    }
    if (draftExercises.length === 0) {
      toast({ variant: "warning", title: "Rutine en az 1 egzersiz eklemelisin." });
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
      title: existing ? "Rutin güncellendi" : "Yeni rutin kaydedildi",
      description: trimmed
    });
  }

  async function handleAddTemplate(tpl: GymStarterTemplate) {
    const cloned = cloneTemplateToRoutine(tpl);
    await gymActions.saveRoutine(cloned);
    setAddedTplIds((prev) => ({ ...prev, [tpl.id]: true }));
    toast({
      variant: "success",
      title: "Rutinlerine eklendi",
      description: tpl.name
    });
    window.setTimeout(() => {
      setAddedTplIds((prev) => ({ ...prev, [tpl.id]: false }));
    }, 1800);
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
    toast({ variant: "success", title: "Rutin çoğaltıldı", description: copy.name });
  }

  async function handleDeleteRoutine(routine: GymRoutine) {
    const ok = await confirm({
      title: "Rutini Sil",
      description: `"${routine.name}" silinecek ve haftalık plandaki atamaları kaldırılacak. Emin misin?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteRoutine(routine.id);
    toast({ variant: "info", title: "Rutin silindi", description: routine.name });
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
        title="Haftalık Program & Rutinler"
        description="Haftanın hangi günü hangi antrenmanı yapacağını belirle, kendi rutinlerini oluştur veya hazır dağılımları tek tıkla uygula."
        actions={
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus size={14} strokeWidth={2} />}
            onClick={openNewRoutineEditor}
          >
            Yeni Rutin
          </Button>
        }
      />

      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: "schedule",
            label: "Haftalık Plan",
            badge: `${scheduledDaysCount}/7`
          },
          {
            id: "mine",
            label: "Rutinlerim",
            badge: data.routines.length
          },
          {
            id: "templates",
            label: "Hazır Şablonlar",
            badge: STARTER_ROUTINES.length
          }
        ]}
      />

      {/* ===== TAB 1: WEEKLY SCHEDULE (PRIMARY PURPOSE) ===== */}
      {activeTab === "schedule" && (
        <div className="gym-body-stack">
          {/* Quick 1-Click Weekly Presets Bar */}
          <div className="gym-split-bar">
            <div className="gym-split-chips">
              <span className="gym-schedule-preset-lbl">
                <CalendarDays size={13} /> Hızlı Haftalık Dağılım:
              </span>
              {WEEKLY_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="gym-split-chip"
                  onClick={() => void handleApplyWeeklyPreset(p)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {scheduledDaysCount > 0 && (
              <Button variant="ghost" size="sm" onClick={() => void handleClearWeeklyPlan()}>
                Planı Temizle
              </Button>
            )}
          </div>

          {/* 7-Day Weekly Planner Grid */}
          <div className="gym-schedule-grid">
            {GYM_WEEKDAYS.map((day) => {
              const assignedId = data.weeklyPlan[day.key];
              const routine = assignedId ? routineById.get(assignedId) : undefined;
              const isToday = day.key === todayKey;
              const estMin = routine ? estimateRoutineDurationMin(routine.exercises) : 0;
              const muscles = routine
                ? collectMuscleTags(routine.exercises, data.customExercises)
                : [];

              return (
                <article
                  key={day.key}
                  className={`gym-day-card ${isToday ? "is-today" : ""} ${
                    routine ? "is-active-day" : "is-rest-day"
                  }`}
                >
                  <div className="gym-day-card-head">
                    <div className="gym-day-title-row">
                      <span className="gym-day-name">{day.label}</span>
                      {isToday && <Badge variant="accent">Bugün</Badge>}
                    </div>
                    <div className="gym-day-select">
                      <Select
                        value={routine ? routine.id : "__rest"}
                        options={daySelectOptions}
                        backdrop
                        onChange={(val) =>
                          void gymActions.setDayPlan(day.key, val === "__rest" ? null : val)
                        }
                      />
                    </div>
                  </div>

                  {routine ? (
                    <div className="gym-day-card-body">
                      <div className="gym-day-meta-row">
                        <span className="gym-routine-meta">
                          {routine.exercises.length} hareket ·{" "}
                          {routine.exercises.reduce((a, e) => a + e.sets, 0)} set · ~{estMin} dk
                        </span>
                        <Button
                          variant={isToday ? "primary" : "secondary"}
                          size="sm"
                          leftIcon={<Play size={12} />}
                          onClick={() => void handleStartWorkout(routine)}
                        >
                          Başlat
                        </Button>
                      </div>

                      {muscles.length > 0 && (
                        <div className="gym-ex-card-tags">
                          {muscles.map((m) => (
                            <span key={m} className="gym-ex-tag is-target">
                              {m}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="gym-day-ex-mini">
                        {routine.exercises.slice(0, 4).map((item, idx) => {
                          const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
                          return (
                            <button
                              key={`${item.exerciseId}-${idx}`}
                              type="button"
                              className="gym-day-ex-mini-row"
                              onClick={() => openPreview(item.exerciseId)}
                            >
                              <span className="gym-routine-ex-name">
                                {ex ? capitalizeFirst(ex.n) : item.exerciseId}
                              </span>
                              <span className="gym-routine-ex-spec">
                                {item.sets}×{item.reps}
                              </span>
                            </button>
                          );
                        })}
                        {routine.exercises.length > 4 && (
                          <span className="gym-dash-more">
                            +{routine.exercises.length - 4} hareket daha
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="gym-day-rest-body">
                      <Coffee size={15} className="gym-rest-ico-muted" />
                      <span>Dinlenme & Toparlanma</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== TAB 2: MY ROUTINES ===== */}
      {activeTab === "mine" && (
        <>
          {data.routines.length === 0 ? (
            <EmptyState
              icon={<Layers size={28} strokeWidth={1.6} />}
              title="Henüz kayıtlı rutinin yok"
              description="Haftalık Plan sekmesinden hazır dağılım seçebilir, Hazır Şablonlar'dan ekleyebilir ya da sıfırdan kendi rutinini oluşturabilirsin."
              action={
                <div className="gym-tags-row">
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Sparkles size={14} />}
                    onClick={() => setActiveTab("templates")}
                  >
                    Hazır Şablonlara Bak
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Plus size={14} />}
                    onClick={openNewRoutineEditor}
                  >
                    Sıfırdan Oluştur
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="gym-routine-grid">
              {data.routines.map((routine) => {
                const totalSets = routine.exercises.reduce((acc, e) => acc + (e.sets || 0), 0);
                const estMin = estimateRoutineDurationMin(routine.exercises);
                const muscles = collectMuscleTags(routine.exercises, data.customExercises);
                const assignedDays = GYM_WEEKDAYS.filter(
                  (d) => data.weeklyPlan[d.key] === routine.id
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
                        Antrenmanı Başlat
                      </Button>
                      <div className="gym-routine-icon-actions">
                        <Tooltip content="Düzenle" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditRoutineEditor(routine)}
                            aria-label="Rutini düzenle"
                          >
                            <Edit3 size={14} />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Çoğalt" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDuplicateRoutine(routine)}
                            aria-label="Rutini çoğalt"
                          >
                            <Copy size={14} />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Sil" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDeleteRoutine(routine)}
                            aria-label="Rutini sil"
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

      {/* ===== TAB 3: STARTER TEMPLATES ===== */}
      {activeTab === "templates" && (
        <>
          <div className="gym-split-bar">
            <div className="gym-split-chips">
              {SPLIT_FILTERS.map((f) => (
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
          </div>

          <div className="gym-routine-grid">
            {filteredTemplates.map((tpl) => {
              const totalSets = tpl.exercises.reduce((acc, e) => acc + e.sets, 0);
              const muscles = collectMuscleTags(tpl.exercises, data.customExercises);
              const isAdded = Boolean(addedTplIds[tpl.id]);
              return (
                <article key={tpl.id} className="gym-routine-card">
                  <div className="gym-routine-card-head">
                    <div className="gym-routine-card-title-wrap">
                      <h3 className="gym-routine-card-title">{tpl.name}</h3>
                      <Badge variant="accent">{tpl.split}</Badge>
                    </div>
                    <div className="gym-routine-meta">
                      <span>{tpl.level}</span>
                      <span>·</span>
                      <span>{tpl.exercises.length} hareket</span>
                      <span>·</span>
                      <span>{totalSets} set</span>
                      <span>·</span>
                      <span className="gym-routine-meta-ico">
                        <Clock size={12} /> ~{tpl.durationMin} dk
                      </span>
                    </div>
                    <p className="gym-routine-desc">{tpl.description}</p>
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
                    {tpl.exercises.map((item, idx) => {
                      const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
                      return (
                        <button
                          key={`${tpl.id}-${item.exerciseId}-${idx}`}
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
                      variant={isAdded ? "secondary" : "primary"}
                      size="sm"
                      leftIcon={isAdded ? <Check size={14} /> : <Plus size={14} />}
                      onClick={() => void handleAddTemplate(tpl)}
                    >
                      {isAdded ? "Rutinlerine Eklendi" : "Rutinlerime Ekle"}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Routine Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? "Rutini Düzenle" : "Yeni Rutin Oluştur"}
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
                {editingId ? "Değişiklikleri Kaydet" : "Rutini Kaydet"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="gym-editor-stack">
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Rutin Adı *</span>
              <Input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Örn: Push — İtiş Günü"
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Bölüm / Split (Opsiyonel)</span>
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
            <div className="gym-ex-section-lbl">RUTİNDEKİ HAREKETLER ({draftExercises.length})</div>

            {draftExercises.length === 0 ? (
              <div className="gym-editor-empty">
                Aşağıdaki arama kutusundan hareket seçip rutine ekleyebilirsin.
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
