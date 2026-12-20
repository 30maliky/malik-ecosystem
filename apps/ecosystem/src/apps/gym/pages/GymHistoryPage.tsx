import { useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Dumbbell,
  Play,
  Plus,
  Scale,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  NumberInput,
  Progress,
  SegmentedControl,
  Select,
  Switch,
  Tabs,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import { MuscleBodyMap } from "../components/MuscleBodyMap";
import {
  analyzeBodyMetrics,
  buildYearHeatmap,
  computeMuscleFatigue,
  computeMuscleStrength,
  computeWeeklyMuscleSets,
  formatWeekLabel,
  getExerciseProgression,
  startOfWeekMondayMs
} from "../gymAnalytics";
import { gymActions, useGymStore } from "../store";
import type { GymBodyEntry, GymWorkoutLog } from "../types";
import {
  buildExerciseBestMap,
  estimateOneRepMax,
  formatDurationClock,
  formatVolume
} from "../workoutStats";
import "../gym.css";

function capitalizeFirst(str: string): string {
  if (!str) return "";
  return str.charAt(0).toLocaleUpperCase("tr-TR") + str.slice(1);
}

function formatFullDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function todayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatHoursMin(totalMin: number): string {
  if (totalMin < 60) return `${totalMin} dk`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} sa ${m} dk` : `${h} sa`;
}

/** Smooth dual-series SVG chart for Body Weight + 7-day Moving Average or single metric */
function MetricTrendChart({
  series,
  secondarySeries,
  unit,
  ariaLabel
}: {
  series: { label: string; value: number }[];
  secondarySeries?: { label: string; value: number }[];
  unit: string;
  ariaLabel: string;
}) {
  if (series.length < 2) return null;
  const allVals = [
    ...series.map((p) => p.value),
    ...(secondarySeries?.map((p) => p.value) ?? [])
  ];
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const pad = Math.max(0.5, (maxV - minV) * 0.18);
  const yMin = minV - pad;
  const yMax = maxV + pad;
  const span = Math.max(0.1, yMax - yMin);

  const W = 580;
  const H = 166;
  const padX = 18;
  const padY = 18;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const toCoords = (pts: { label: string; value: number }[]) =>
    pts.map((p, idx) => ({
      x: padX + (idx / Math.max(1, pts.length - 1)) * innerW,
      y: padY + (1 - (p.value - yMin) / span) * innerH,
      ...p
    }));

  const primary = toCoords(series);
  const secondary = secondarySeries ? toCoords(secondarySeries) : null;

  const pathOf = (coords: { x: number; y: number }[]) =>
    coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");

  const mainLine = pathOf(primary);
  const areaLine = `${mainLine} L ${(primary[primary.length - 1]?.x ?? W).toFixed(1)} ${(H - padY).toFixed(1)} L ${padX} ${(H - padY).toFixed(1)} Z`;

  return (
    <div className="gym-weight-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="gym-weight-chart" role="img" aria-label={ariaLabel}>
        <defs>
          <linearGradient id="gymChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal guide lines */}
        <line x1={padX} y1={padY} x2={W - padX} y2={padY} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H / 2} x2={W - padX} y2={H / 2} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="var(--border)" />

        <path d={areaLine} fill="url(#gymChartGrad)" />

        {/* Raw series if trend is primary */}
        {secondary && (
          <path
            d={pathOf(secondary)}
            fill="none"
            stroke="var(--text-muted)"
            strokeOpacity="0.45"
            strokeWidth="1.4"
            strokeDasharray="3 3"
          />
        )}

        <path
          d={mainLine}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {primary.map((c, idx) => (
          <circle
            key={`${c.label}-${idx}`}
            cx={c.x}
            cy={c.y}
            r="3.2"
            fill="var(--surface)"
            stroke="var(--accent)"
            strokeWidth="2"
          >
            <title>{`${c.label}: ${c.value} ${unit}`}</title>
          </circle>
        ))}
      </svg>
      <div className="gym-chart-axis">
        <span>{series[0]?.label}</span>
        <span>
          Min {Math.round(minV * 10) / 10} {unit} · Maks {Math.round(maxV * 10) / 10} {unit}
        </span>
        <span>{series[series.length - 1]?.label}</span>
      </div>
    </div>
  );
}

export function GymHistoryPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const silhouette = data.settings.bodySilhouette ?? "male";

  const [activeTab, setActiveTab] = useState("overview");

  // Overview state
  const [heatmapMetric, setHeatmapMetric] = useState<"duration" | "volume">("duration");
  const [selectedWorkout, setSelectedWorkout] = useState<GymWorkoutLog | null>(null);

  // Lifts & Muscles state
  const [muscleMode, setMuscleMode] = useState<"sets" | "fatigue" | "strength">("sets");
  const [weekOffset, setWeekOffset] = useState(0);
  const [showAllMuscles, setShowAllMuscles] = useState(false);
  const [selectedExId, setSelectedExId] = useState("");
  const [exChartMetric, setExChartMetric] = useState<"orm" | "maxWeight" | "volume">("orm");

  // Body state
  const [bodyChartMetric, setBodyChartMetric] = useState<"weight" | "fat" | "waist" | "arm">("weight");
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [mDate, setMDate] = useState(todayDateInput);
  const [mWeight, setMWeight] = useState("");
  const [mFat, setMFat] = useState("");
  const [mWaist, setMWaist] = useState("");
  const [mChest, setMChest] = useState("");
  const [mArm, setMArm] = useState("");
  const [mThigh, setMThigh] = useState("");
  const [mNote, setMNote] = useState("");

  // Analytics computations
  const heatmap = useMemo(
    () => buildYearHeatmap(data.workouts, heatmapMetric, 52),
    [data.workouts, heatmapMetric]
  );

  const selectedWeekStartMs = useMemo(() => {
    const base = startOfWeekMondayMs(new Date());
    return base + weekOffset * 7 * 86_400_000;
  }, [weekOffset]);

  const weeklyMuscles = useMemo(
    () => computeWeeklyMuscleSets(data.workouts, data.customExercises, selectedWeekStartMs),
    [data.workouts, data.customExercises, selectedWeekStartMs]
  );

  const fatigueMuscles = useMemo(
    () => computeMuscleFatigue(data.workouts, data.customExercises),
    [data.workouts, data.customExercises]
  );

  const strengthMuscles = useMemo(
    () => computeMuscleStrength(data.workouts, data.customExercises),
    [data.workouts, data.customExercises]
  );

  const loggedExerciseOptions = useMemo(() => {
    const map = buildExerciseBestMap(data.workouts);
    return Array.from(map.entries())
      .map(([id, best]) => {
        const ex = findExerciseInCatalogue(id, data.customExercises);
        return {
          value: id,
          label: ex ? capitalizeFirst(ex.n) : id,
          badge: `${best.best1RM} ${unit}`
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "tr"));
  }, [data.workouts, data.customExercises, unit]);

  const activeExerciseId = selectedExId || loggedExerciseOptions[0]?.value || "";
  const exerciseProgress = useMemo(
    () => (activeExerciseId ? getExerciseProgression(data.workouts, activeExerciseId) : []),
    [data.workouts, activeExerciseId]
  );

  const bodyAnalysis = useMemo(
    () =>
      analyzeBodyMetrics(
        data.bodyEntries,
        data.settings.heightCm,
        data.settings.targetWeightKg
      ),
    [data.bodyEntries, data.settings.heightCm, data.settings.targetWeightKg]
  );

  const bodyChartData = useMemo(() => {
    if (bodyChartMetric === "weight") {
      const pts = bodyAnalysis.trendPoints.slice(-30);
      return {
        primary: pts.map((p) => ({ label: p.date.slice(5), value: p.trend })),
        secondary: pts.map((p) => ({ label: p.date.slice(5), value: p.weight })),
        unit,
        emptyMsg: "Trend grafiği için en az 2 kilo kaydı gerekli."
      };
    }
    const sorted = [...data.bodyEntries].sort((a, b) => a.date.localeCompare(b.date));
    if (bodyChartMetric === "fat") {
      const pts = sorted.filter((e) => e.bodyFatPct && e.bodyFatPct > 0).slice(-30);
      return {
        primary: pts.map((p) => ({ label: p.date.slice(5), value: p.bodyFatPct ?? 0 })),
        unit: "%",
        emptyMsg: "Grafik için en az 2 yağ oranı (%) kaydı ekle."
      };
    }
    if (bodyChartMetric === "waist") {
      const pts = sorted.filter((e) => e.waistCm && e.waistCm > 0).slice(-30);
      return {
        primary: pts.map((p) => ({ label: p.date.slice(5), value: p.waistCm ?? 0 })),
        unit: "cm",
        emptyMsg: "Grafik için en az 2 bel çevresi (cm) kaydı ekle."
      };
    }
    const pts = sorted.filter((e) => e.armCm && e.armCm > 0).slice(-30);
    return {
      primary: pts.map((p) => ({ label: p.date.slice(5), value: p.armCm ?? 0 })),
      unit: "cm",
      emptyMsg: "Grafik için en az 2 kol çevresi (cm) kaydı ekle."
    };
  }, [bodyChartMetric, bodyAnalysis.trendPoints, data.bodyEntries, unit]);

  function openWeightModal() {
    const latest = data.bodyEntries[0];
    setMDate(todayDateInput());
    setMWeight(latest ? String(latest.weightKg) : "");
    setMFat(latest?.bodyFatPct ? String(latest.bodyFatPct) : "");
    setMWaist(latest?.waistCm ? String(latest.waistCm) : "");
    setMChest(latest?.chestCm ? String(latest.chestCm) : "");
    setMArm(latest?.armCm ? String(latest.armCm) : "");
    setMThigh(latest?.thighCm ? String(latest.thighCm) : "");
    setMNote("");
    setWeightModalOpen(true);
  }

  function parseOptNum(raw: string, min: number, max: number): number | undefined {
    const t = raw.trim().replace(",", ".");
    if (!t) return undefined;
    const n = Number(t);
    if (!Number.isFinite(n) || n < min || n > max) return undefined;
    return Math.round(n * 10) / 10;
  }

  async function handleSaveBodyEntry() {
    const w = parseOptNum(mWeight, 20, 400);
    if (!w) {
      toast({ variant: "warning", title: "Geçerli bir kilo değeri gir (örn. 76.5)" });
      return;
    }
    const entry: GymBodyEntry = {
      id: `body-${Date.now()}`,
      date: mDate || todayDateInput(),
      weightKg: w,
      bodyFatPct: parseOptNum(mFat, 2, 65),
      waistCm: parseOptNum(mWaist, 40, 200),
      chestCm: parseOptNum(mChest, 50, 200),
      armCm: parseOptNum(mArm, 15, 80),
      thighCm: parseOptNum(mThigh, 25, 120),
      note: mNote.trim() || undefined
    };
    await gymActions.addBodyEntry(entry);
    setWeightModalOpen(false);
    setActiveTab("body");
    toast({
      variant: "success",
      title: "Vücut ölçümü kaydedildi",
      description: `${entry.weightKg} ${unit}${entry.bodyFatPct ? ` · %${entry.bodyFatPct} yağ` : ""}`
    });
  }

  async function handleDeleteBodyEntry(entry: GymBodyEntry) {
    const ok = await confirm({
      title: "Ölçüm Kaydını Sil",
      description: `${entry.date} tarihli ${entry.weightKg} ${unit} kaydı silinsin mi?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteBodyEntry(entry.id);
    toast({ variant: "info", title: "Kayıt silindi" });
  }

  async function handleDeleteWorkout(w: GymWorkoutLog) {
    const ok = await confirm({
      title: "Antrenman Kaydını Sil",
      description: `"${w.name}" kaydı geçmişten kalıcı olarak silinsin mi?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteWorkout(w.id);
    if (selectedWorkout?.id === w.id) setSelectedWorkout(null);
    toast({ variant: "info", title: "Antrenman silindi" });
  }

  const activeMuscleLevels =
    muscleMode === "sets"
      ? weeklyMuscles.levels
      : muscleMode === "fatigue"
        ? fatigueMuscles.levels
        : strengthMuscles.levels;

  const visibleMuscleCount = showAllMuscles ? 13 : 5;

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · ANALİTİK"
        title="İstatistik & Vücut"
        description="52 haftalık ısı haritası, kas hacmi/yorgunluk analizi, 1RM ilerleme eğrileri ve detaylı vücut kompozisyonu."
        actions={
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus size={14} strokeWidth={2} />}
            onClick={openWeightModal}
          >
            Ölçüm Kaydet
          </Button>
        }
      />

      {/* Frameless 4-Tab Bar */}
      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "overview", label: "Genel Bakış", badge: data.workouts.length },
          { id: "lifts", label: "Kaldırışlar & Kaslar" },
          { id: "body", label: "Vücut", badge: data.bodyEntries.length },
          { id: "settings", label: "Ayarlar" }
        ]}
      />

      {/* ===== TAB 1: GENEL BAKIŞ (52-Week Heatmap + KPIs + History) ===== */}
      {activeTab === "overview" && (
        <div className="gym-body-stack">
          {/* 52-Week Activity Heatmap */}
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">Yıllık Aktivite Haritası</h2>
                <p className="gym-panel-desc">
                  Son 52 hafta · {heatmap.totalWorkouts} antrenman ·{" "}
                  {formatHoursMin(heatmap.totalDurationMin)} · {heatmap.weekStreak} hafta seri
                </p>
              </div>
              <SegmentedControl
                value={heatmapMetric}
                onChange={(v) => setHeatmapMetric(v === "volume" ? "volume" : "duration")}
                options={[
                  { value: "duration", label: "Süre" },
                  { value: "volume", label: "Hacim" }
                ]}
              />
            </div>

            <div className="gym-panel-body">
              <div className="gym-hm-scroll">
                <div className="gym-hm-inner">
                  <div className="gym-hm-months">
                    {heatmap.monthLabels.map((m, idx) => (
                      <span
                        key={`${m.label}-${idx}`}
                        className="gym-hm-month"
                        style={{ gridColumnStart: m.weekIndex + 2 }}
                      >
                        {m.label}
                      </span>
                    ))}
                  </div>

                  <div className="gym-hm-grid">
                    <div className="gym-hm-day-labels">
                      <span>Pzt</span>
                      <span />
                      <span>Çar</span>
                      <span />
                      <span>Cum</span>
                      <span />
                      <span />
                    </div>
                    {heatmap.weeks.map((week, wIdx) => (
                      <div key={wIdx} className="gym-hm-col">
                        {week.map((day) => (
                          <div
                            key={day.iso}
                            className={`gym-hm-cell l${day.level} ${day.isToday ? "is-today" : ""} ${
                              day.isFuture ? "is-future" : ""
                            }`}
                            title={
                              day.workouts > 0
                                ? `${day.iso}: ${day.workouts} antrenman · ${day.durationMin} dk · ${formatVolume(day.volume, unit)}`
                                : day.iso
                            }
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="gym-hm-footer">
                <span className="gym-routine-meta">
                  Toplam hacim: {formatVolume(heatmap.totalVolume, unit)}
                </span>
                <div className="gym-hm-legend">
                  <span>Az</span>
                  <span className="gym-hm-cell l0" />
                  <span className="gym-hm-cell l1" />
                  <span className="gym-hm-cell l2" />
                  <span className="gym-hm-cell l3" />
                  <span className="gym-hm-cell l4" />
                  <span>Çok</span>
                </div>
              </div>
            </div>
          </section>

          {/* Workout History */}
          {data.workouts.length === 0 ? (
            <EmptyState
              icon={<Activity size={26} strokeWidth={1.6} />}
              title="Henüz tamamlanmış antrenman yok"
              description="İlk antrenmanını bitirdiğinde ısı haritası, kas analizleri ve 1RM grafiklerin otomatik dolacak."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Play size={13} />}
                  onClick={() => ctx.navigate("workout")}
                >
                  Antrenman Başlat
                </Button>
              }
            />
          ) : (
            <div className="gym-history-list">
              {data.workouts.map((w) => (
                <article key={w.id} className="gym-history-card">
                  <button
                    type="button"
                    className="gym-history-card-main"
                    onClick={() => setSelectedWorkout(w)}
                  >
                    <div className="gym-history-card-head">
                      <div className="gym-routine-card-title-wrap">
                        <h3 className="gym-routine-card-title">{w.name}</h3>
                        {w.prCount > 0 && (
                          <span className="gym-pr-pill">
                            <Trophy size={11} /> {w.prCount} PR
                          </span>
                        )}
                      </div>
                      <span className="gym-history-date">{formatFullDate(w.finishedAt)}</span>
                    </div>

                    <div className="gym-routine-meta">
                      <span className="gym-routine-meta-ico">
                        <Clock size={12} /> {formatDurationClock(w.durationSec)}
                      </span>
                      <span>·</span>
                      <span>{w.exercises.length} hareket</span>
                      <span>·</span>
                      <span>{w.totalSets} set</span>
                      <span>·</span>
                      <span className="gym-history-vol">{formatVolume(w.totalVolume, unit)}</span>
                    </div>

                    {w.note && <p className="gym-routine-desc">{w.note}</p>}
                  </button>

                  <div className="gym-history-card-side">
                    <Tooltip content="Kaydı sil" placement="top">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeleteWorkout(w)}
                        aria-label="Antrenman kaydını sil"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </Tooltip>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== TAB 2: KALDIRIŞLAR & KASLAR ===== */}
      {activeTab === "lifts" && (
        <div className="gym-body-stack">
          {/* Exercise Progression Curve */}
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">Egzersiz İlerlemesi</h2>
                <p className="gym-panel-desc">
                  Her hareketin zaman içindeki tahmini 1RM, maksimum ağırlık ve hacim eğrisi
                </p>
              </div>
              {loggedExerciseOptions.length > 0 && (
                <SegmentedControl
                  value={exChartMetric}
                  onChange={(v) =>
                    setExChartMetric(v === "maxWeight" || v === "volume" ? v : "orm")
                  }
                  options={[
                    { value: "orm", label: "1RM" },
                    { value: "maxWeight", label: "Maks" },
                    { value: "volume", label: "Hacim" }
                  ]}
                />
              )}
            </div>

            <div className="gym-panel-body gym-editor-stack">
              {loggedExerciseOptions.length === 0 ? (
                <div className="gym-editor-empty">
                  İlk antrenmanını bitirdiğinde egzersiz ilerleme eğrilerin burada belirecek.
                </div>
              ) : (
                <>
                  <div className="gym-ex-progress-pick">
                    <Select
                      value={activeExerciseId}
                      options={loggedExerciseOptions}
                      searchable
                      backdrop
                      placeholder="Egzersiz seç..."
                      onChange={setSelectedExId}
                    />
                  </div>

                  {exerciseProgress.length >= 2 ? (
                    <MetricTrendChart
                      series={exerciseProgress.map((p) => ({
                        label: p.label,
                        value:
                          exChartMetric === "orm"
                            ? p.orm
                            : exChartMetric === "maxWeight"
                              ? p.maxWeight
                              : p.volume
                      }))}
                      unit={unit}
                      ariaLabel="Egzersiz ilerleme grafiği"
                    />
                  ) : (
                    <div className="gym-editor-empty">
                      {exerciseProgress.length === 1
                        ? `Son kayıt (${exerciseProgress[0]?.label}): ${exerciseProgress[0]?.bestSet} ${unit} (1RM ~${exerciseProgress[0]?.orm} ${unit}). Grafik çizilmesi için en az 2 seans gerekli.`
                        : "Bu hareket için ağırlıklı çalışma seti henüz kaydedilmedi."}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* Muscle Analytics (BodyMap + Set / Fatigue / Strength) */}
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">Kas Analitiği</h2>
                <p className="gym-panel-desc">
                  {muscleMode === "sets"
                    ? "Haftalık etkili çalışma setleri (birincil 1.0, yardımcı 0.4) ve hipertrofi hedef aralıkları"
                    : muscleMode === "fatigue"
                      ? "Son 96 saatlik antrenman yüküne göre anlık kas toparlanma durumu"
                      : "Tüm zamanların kas grubu bazlı en yüksek tahmini 1RM değerleri"}
                </p>
              </div>
              <SegmentedControl
                value={muscleMode}
                onChange={(v) =>
                  setMuscleMode(v === "fatigue" || v === "strength" ? v : "sets")
                }
                options={[
                  { value: "sets", label: "Set" },
                  { value: "fatigue", label: "Yorgunluk" },
                  { value: "strength", label: "Kuvvet" }
                ]}
              />
            </div>

            <div className="gym-panel-body gym-muscle-analytics-body">
              {muscleMode === "sets" && (
                <div className="gym-week-nav">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setWeekOffset((w) => w - 1)}
                    aria-label="Önceki hafta"
                  >
                    <ChevronLeft size={15} />
                  </Button>
                  <span className="gym-week-nav-label">
                    {formatWeekLabel(selectedWeekStartMs)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={weekOffset >= 0}
                    onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
                    aria-label="Sonraki hafta"
                  >
                    <ChevronRight size={15} />
                  </Button>
                </div>
              )}

              <MuscleBodyMap
                levels={activeMuscleLevels}
                silhouette={silhouette}
                showLegend
              />

              {/* Per-muscle rows */}
              <div className="gym-muscle-target-list">
                {muscleMode === "sets" &&
                  weeklyMuscles.rows.slice(0, visibleMuscleCount).map((row) => {
                    const maxScale = Math.max(24, row.hi + 6);
                    const loPct = (row.lo / maxScale) * 100;
                    const hiPct = (row.hi / maxScale) * 100;
                    const valPct = Math.min(100, (row.sets / maxScale) * 100);
                    return (
                      <div key={row.slug} className="gym-target-row">
                        <span className="gym-target-name">{row.label}</span>
                        <div className="gym-target-track">
                          <div
                            className="gym-target-zone"
                            style={{ left: `${loPct}%`, width: `${hiPct - loPct}%` }}
                            title={`Optimal aralık: ${row.lo}–${row.hi} set`}
                          />
                          {row.sets > 0 && (
                            <div
                              className={`gym-target-fill is-${row.status}`}
                              style={{ width: `${valPct}%` }}
                            />
                          )}
                        </div>
                        <span className="gym-target-val">
                          <strong>{row.sets}</strong> / {row.lo}–{row.hi}
                        </span>
                      </div>
                    );
                  })}

                {muscleMode === "fatigue" &&
                  fatigueMuscles.rows.slice(0, visibleMuscleCount).map((row) => (
                    <div key={row.slug} className="gym-target-row">
                      <span className="gym-target-name">{row.label}</span>
                      <div className="gym-target-track">
                        <div
                          className={`gym-target-fill ${
                            row.fatiguePct >= 65
                              ? "is-above"
                              : row.fatiguePct >= 30
                                ? "is-below"
                                : "is-in"
                          }`}
                          style={{ width: `${row.recoveryPct}%` }}
                        />
                      </div>
                      <span className="gym-target-val">
                        <strong>%{row.recoveryPct}</strong> · {row.statusLabel}
                      </span>
                    </div>
                  ))}

                {muscleMode === "strength" &&
                  strengthMuscles.rows.slice(0, visibleMuscleCount).map((row) => (
                    <div key={row.slug} className="gym-target-row">
                      <span className="gym-target-name">{row.label}</span>
                      <div className="gym-target-track">
                        <div
                          className="gym-target-fill is-in"
                          style={{ width: `${row.level * 25}%` }}
                        />
                      </div>
                      <span className="gym-target-val">
                        {row.best1RM > 0 ? (
                          <>
                            <strong>{row.best1RM}</strong> {unit}
                          </>
                        ) : (
                          "—"
                        )}
                      </span>
                    </div>
                  ))}
              </div>

              <div className="gym-load-more">
                <Button
                  variant="ghost"
                  size="sm"
                  rightIcon={showAllMuscles ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  onClick={() => setShowAllMuscles((v) => !v)}
                >
                  {showAllMuscles ? "Daha az göster" : "Tüm 13 kas grubunu göster"}
                </Button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ===== TAB 3: VÜCUT KOMPOZİSYONU & ÖLÇÜMLER ===== */}
      {activeTab === "body" && (
        <div className="gym-body-stack">
          {!bodyAnalysis.latest ? (
            <EmptyState
              icon={<Scale size={28} strokeWidth={1.6} />}
              title="Henüz vücut ölçümü yok"
              description="Kilo, yağ oranı ve çevre ölçümlerini kaydettiğinde 7 günlük trend, haftalık hız, BKİ, yağsız kütle ve hedef tahmini otomatik hesaplanır."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus size={14} />}
                  onClick={openWeightModal}
                >
                  İlk Ölçümü Kaydet
                </Button>
              }
            />
          ) : (
            <>
              {/* 4-Card Body Composition KPI Strip */}
              <div className="gym-kpi-grid">
                <div className="gym-kpi-card">
                  <span className="gym-ex-meta-lbl">GÜNCEL KİLO</span>
                  <span className="gym-kpi-val">
                    {bodyAnalysis.latest.weightKg} <small>{unit}</small>
                  </span>
                  <span className="gym-kpi-sub">
                    Min {bodyAnalysis.minWeight} · Maks {bodyAnalysis.maxWeight} {unit}
                  </span>
                </div>

                <div className="gym-kpi-card">
                  <span className="gym-ex-meta-lbl">HAFTALIK HIZ (21G)</span>
                  <span className="gym-kpi-val">
                    {bodyAnalysis.weeklyRate !== null ? (
                      <span className="gym-delta-inline">
                        {bodyAnalysis.weeklyRate < 0 ? (
                          <TrendingDown size={16} className="gym-kpi-good" />
                        ) : bodyAnalysis.weeklyRate > 0 ? (
                          <TrendingUp size={16} className="gym-rest-ico" />
                        ) : null}
                        {bodyAnalysis.weeklyRate > 0 ? "+" : ""}
                        {bodyAnalysis.weeklyRate} <small>{unit}/hf</small>
                      </span>
                    ) : (
                      "—"
                    )}
                  </span>
                  <span className="gym-kpi-sub">
                    {bodyAnalysis.weeklyRatePct !== null
                      ? `Haftada %${bodyAnalysis.weeklyRatePct > 0 ? "+" : ""}${bodyAnalysis.weeklyRatePct}`
                      : "En az 3 tartı (5+ gün) gerekli"}
                  </span>
                </div>

                <div className="gym-kpi-card">
                  <span className="gym-ex-meta-lbl">BKİ (BMI)</span>
                  <span className="gym-kpi-val">
                    {bodyAnalysis.bmi !== null ? bodyAnalysis.bmi : "—"}
                  </span>
                  <span className="gym-kpi-sub">
                    {bodyAnalysis.bmiCategory
                      ? `${bodyAnalysis.bmiCategory} (${data.settings.heightCm} cm)`
                      : "Ayarlar'dan boyunu gir"}
                  </span>
                </div>

                <div className="gym-kpi-card">
                  <span className="gym-ex-meta-lbl">YAĞSIZ KÜTLE (LBM)</span>
                  <span className="gym-kpi-val">
                    {bodyAnalysis.leanMassKg !== null ? (
                      <>
                        {bodyAnalysis.leanMassKg} <small>{unit}</small>
                      </>
                    ) : (
                      "—"
                    )}
                  </span>
                  <span className="gym-kpi-sub">
                    {bodyAnalysis.fatMassKg !== null
                      ? `Yağ kütlesi: ${bodyAnalysis.fatMassKg} ${unit}`
                      : "Ölçüme yağ % ekle"}
                  </span>
                </div>
              </div>

              {/* Target Weight Progress */}
              {data.settings.targetWeightKg && data.settings.targetWeightKg > 20 && (
                <section className="gym-panel">
                  <div className="gym-panel-body gym-target-goal-body">
                    <div className="gym-target-goal-head">
                      <span className="gym-target-goal-title">
                        <Target size={15} className="gym-rest-ico" />
                        Hedef Kilo: {data.settings.targetWeightKg} {unit}
                      </span>
                      <span className="gym-routine-meta">
                        Kalan:{" "}
                        {Math.abs(
                          Math.round(
                            (data.settings.targetWeightKg - bodyAnalysis.latest.weightKg) * 10
                          ) / 10
                        )}{" "}
                        {unit}
                        {bodyAnalysis.etaWeeks ? ` · Tahmini ~${bodyAnalysis.etaWeeks} hafta` : ""}
                      </span>
                    </div>
                    <Progress
                      value={bodyAnalysis.targetProgressPct ?? 0}
                      variant="accent"
                      size="sm"
                    />
                  </div>
                </section>
              )}

              {/* Multi-Metric Body Chart */}
              <section className="gym-panel">
                <div className="gym-panel-head">
                  <div>
                    <h2 className="gym-panel-title">Vücut Değişim Grafiği</h2>
                    <p className="gym-panel-desc">
                      {bodyChartMetric === "weight"
                        ? "Turuncu çizgi 7 günlük hareketli ortalama, kesikli çizgi günlük tartılar"
                        : "Zaman içindeki vücut ölçümlerin"}
                    </p>
                  </div>
                  <SegmentedControl
                    value={bodyChartMetric}
                    onChange={(v) =>
                      setBodyChartMetric(
                        v === "fat" || v === "waist" || v === "arm" ? v : "weight"
                      )
                    }
                    options={[
                      { value: "weight", label: "Kilo" },
                      { value: "fat", label: "Yağ %" },
                      { value: "waist", label: "Bel" },
                      { value: "arm", label: "Kol" }
                    ]}
                  />
                </div>
                <div className="gym-panel-body">
                  {bodyChartData.primary.length >= 2 ? (
                    <MetricTrendChart
                      series={bodyChartData.primary}
                      secondarySeries={bodyChartData.secondary}
                      unit={bodyChartData.unit}
                      ariaLabel="Vücut ölçüm grafiği"
                    />
                  ) : (
                    <div className="gym-editor-empty">{bodyChartData.emptyMsg}</div>
                  )}
                </div>
              </section>

              {/* Weekly Means + Raw Entries */}
              <div className="gym-dash-grid">
                <section className="gym-panel">
                  <div className="gym-panel-head">
                    <div>
                      <h2 className="gym-panel-title">Haftalık Ortalamalar</h2>
                      <p className="gym-panel-desc">Günlük su/tuz dalgalanmalarından arındırılmış</p>
                    </div>
                  </div>
                  <div className="gym-recent-list">
                    {bodyAnalysis.weeklyMeans.slice(0, 8).map((wk) => (
                      <div key={wk.weekStartIso} className="gym-body-row">
                        <div className="gym-body-row-left">
                          <span className="gym-body-weight">
                            {wk.avg} {unit}
                          </span>
                          <span className="gym-body-date">
                            {wk.label} ({wk.count} tartı)
                          </span>
                        </div>
                        {wk.delta !== null && wk.delta !== 0 && (
                          <Badge variant={wk.delta < 0 ? "success" : "accent"}>
                            {wk.delta > 0 ? "+" : ""}
                            {wk.delta} {unit}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="gym-panel">
                  <div className="gym-panel-head">
                    <div>
                      <h2 className="gym-panel-title">Tüm Ölçümler</h2>
                      <p className="gym-panel-desc">Kilo, yağ % ve çevre kayıtların</p>
                    </div>
                  </div>
                  <div className="gym-recent-list">
                    {data.bodyEntries.slice(0, 12).map((entry) => (
                      <div key={entry.id} className="gym-body-row">
                        <div className="gym-body-row-left">
                          <span className="gym-body-weight">
                            {entry.weightKg} {unit}
                          </span>
                          <span className="gym-body-date">{entry.date}</span>
                          {entry.bodyFatPct && (
                            <span className="gym-ex-tag">%{entry.bodyFatPct} yağ</span>
                          )}
                          {entry.waistCm && (
                            <span className="gym-ex-tag">Bel {entry.waistCm}cm</span>
                          )}
                          {entry.armCm && (
                            <span className="gym-ex-tag">Kol {entry.armCm}cm</span>
                          )}
                          {entry.note && <span className="gym-body-note">· {entry.note}</span>}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDeleteBodyEntry(entry)}
                          aria-label="Kilo kaydını sil"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===== TAB 4: GRUPLANMIŞ AYARLAR ===== */}
      {activeTab === "settings" && (
        <div className="gym-settings-grid">
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">Antrenman & Sayaç</h2>
                <p className="gym-panel-desc">Haftalık hedef, dinlenme süresi ve uyarılar</p>
              </div>
            </div>
            <div className="gym-panel-body gym-settings-rows">
              <div className="gym-setting-row">
                <div>
                  <div className="gym-setting-lbl">Haftalık Hedef</div>
                  <div className="gym-setting-desc">Haftada kaç gün antrenman hedefliyorsun?</div>
                </div>
                <div className="gym-setting-ctrl">
                  <NumberInput
                    value={data.settings.weeklyGoal}
                    min={1}
                    max={7}
                    step={1}
                    suffix="gün"
                    onChange={(v) => void gymActions.updateSettings({ weeklyGoal: v })}
                  />
                </div>
              </div>

              <div className="gym-setting-row">
                <div>
                  <div className="gym-setting-lbl">Varsayılan Dinlenme</div>
                  <div className="gym-setting-desc">Yeni eklenen hareketlerin dinlenme süresi</div>
                </div>
                <div className="gym-setting-ctrl">
                  <NumberInput
                    value={data.settings.defaultRestSec}
                    min={15}
                    max={600}
                    step={15}
                    suffix="sn"
                    onChange={(v) => void gymActions.updateSettings({ defaultRestSec: v })}
                  />
                </div>
              </div>

              <Switch
                label="Dinlenme Bitiş Sesi"
                description="Sayaç sıfırlandığında yumuşak zil sesi çal"
                checked={data.settings.restSound !== false}
                onChange={(checked) => void gymActions.updateSettings({ restSound: checked })}
              />

              <Switch
                label="Mobil Titreşim"
                description="Telefonda dinlenme bitince kısa titreşim ver"
                checked={data.settings.restVibrate !== false}
                onChange={(checked) => void gymActions.updateSettings({ restVibrate: checked })}
              />
            </div>
          </section>

          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">Vücut Profili & Birimler</h2>
                <p className="gym-panel-desc">BKİ, hedef kilo tahmini ve anatomik kas haritası</p>
              </div>
            </div>
            <div className="gym-panel-body gym-settings-rows">
              <div className="gym-setting-row">
                <div>
                  <div className="gym-setting-lbl">Ağırlık Birimi</div>
                  <div className="gym-setting-desc">Tüm setler, 1RM ve vücut kayıtları</div>
                </div>
                <SegmentedControl
                  value={unit}
                  onChange={(v) =>
                    void gymActions.updateSettings({ weightUnit: v === "lb" ? "lb" : "kg" })
                  }
                  options={[
                    { value: "kg", label: "kg" },
                    { value: "lb", label: "lb" }
                  ]}
                />
              </div>

              <div className="gym-setting-row">
                <div>
                  <div className="gym-setting-lbl">Boy (cm)</div>
                  <div className="gym-setting-desc">BKİ (BMI) hesaplaması için kullanılır</div>
                </div>
                <div className="gym-setting-ctrl">
                  <NumberInput
                    value={data.settings.heightCm ?? 178}
                    min={120}
                    max={230}
                    step={1}
                    suffix="cm"
                    onChange={(v) => void gymActions.updateSettings({ heightCm: v })}
                  />
                </div>
              </div>

              <div className="gym-setting-row">
                <div>
                  <div className="gym-setting-lbl">Hedef Kilo ({unit})</div>
                  <div className="gym-setting-desc">İlerleme çubuğu ve tahmini varış haftası</div>
                </div>
                <div className="gym-setting-ctrl">
                  <NumberInput
                    value={data.settings.targetWeightKg ?? 75}
                    min={35}
                    max={200}
                    step={0.5}
                    suffix={unit}
                    onChange={(v) => void gymActions.updateSettings({ targetWeightKg: v })}
                  />
                </div>
              </div>

              <div className="gym-setting-row">
                <div>
                  <div className="gym-setting-lbl">Kas Haritası Silüeti</div>
                  <div className="gym-setting-desc">Anatomik görünüm seçimi</div>
                </div>
                <SegmentedControl
                  value={silhouette}
                  onChange={(v) =>
                    void gymActions.updateSettings({
                      bodySilhouette: v === "female" ? "female" : "male"
                    })
                  }
                  options={[
                    { value: "male", label: "Erkek" },
                    { value: "female", label: "Kadın" }
                  ]}
                />
              </div>

              <div className="gym-field">
                <span className="gym-field-lbl">Mobil Video Sunucu URL (Opsiyonel)</span>
                <Input
                  value={data.settings.mediaBaseUrl}
                  placeholder="https://media.example.com/gym"
                  onChange={(e) =>
                    void gymActions.updateSettings({ mediaBaseUrl: e.target.value })
                  }
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Workout Detail Modal */}
      <Modal
        open={Boolean(selectedWorkout)}
        onClose={() => setSelectedWorkout(null)}
        title={selectedWorkout?.name ?? ""}
        maxWidth={560}
        footer={
          selectedWorkout && (
            <div className="gym-modal-footer">
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Trash2 size={13} />}
                onClick={() => void handleDeleteWorkout(selectedWorkout)}
              >
                Kaydı Sil
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setSelectedWorkout(null)}>
                Kapat
              </Button>
            </div>
          )
        }
      >
        {selectedWorkout && (
          <div className="gym-ex-detail">
            <div className="gym-ex-meta-grid">
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Tarih</span>
                <span className="gym-ex-meta-val">{formatFullDate(selectedWorkout.finishedAt)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Süre</span>
                <span className="gym-ex-meta-val">
                  {formatDurationClock(selectedWorkout.durationSec)}
                </span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Toplam Hacim</span>
                <span className="gym-ex-meta-val is-accent">
                  {formatVolume(selectedWorkout.totalVolume, unit)}
                </span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Set / PR</span>
                <span className="gym-ex-meta-val">
                  {selectedWorkout.totalSets} set
                  {selectedWorkout.prCount > 0 ? ` · ${selectedWorkout.prCount} PR` : ""}
                </span>
              </div>
            </div>

            {selectedWorkout.note && (
              <div className="gym-workout-note-box">{selectedWorkout.note}</div>
            )}

            <div className="gym-detail-ex-list">
              {selectedWorkout.exercises.map((wex, idx) => {
                const ex = findExerciseInCatalogue(wex.exerciseId, data.customExercises);
                return (
                  <div key={wex.id} className="gym-detail-ex-block">
                    <div className="gym-detail-ex-title">
                      <span className="gym-routine-ex-idx">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <Dumbbell size={13} className="gym-rest-ico-muted" />
                      <span>{ex ? capitalizeFirst(ex.n) : wex.exerciseId}</span>
                    </div>
                    <div className="gym-detail-sets">
                      {wex.sets.map((s, sIdx) => {
                        const orm = estimateOneRepMax(s.weight, s.reps);
                        return (
                          <div key={s.id} className="gym-detail-set-line">
                            <span className="gym-detail-set-idx">
                              {s.kind === "warmup" ? "I" : s.kind === "drop" ? "D" : `#${sIdx + 1}`}
                            </span>
                            <span className="gym-detail-set-val">
                              {s.weight} {unit} × {s.reps}
                            </span>
                            <span className="gym-detail-set-orm">
                              {orm > 0 ? `1RM ~${orm}` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Modal>

      {/* Rich Body Composition Entry Modal */}
      <Modal
        open={weightModalOpen}
        onClose={() => setWeightModalOpen(false)}
        title="Vücut Ölçümü Kaydet"
        maxWidth={500}
        footer={
          <div className="gym-modal-footer">
            <Button variant="secondary" size="sm" onClick={() => setWeightModalOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSaveBodyEntry()}>
              Kaydet
            </Button>
          </div>
        }
      >
        <div className="gym-form-stack">
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Tarih</span>
              <Input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Ağırlık ({unit}) *</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="76.5"
                value={mWeight}
                onChange={(e) => setMWeight(e.target.value)}
              />
            </label>
          </div>

          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Yağ Oranı (%)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="15.0"
                value={mFat}
                onChange={(e) => setMFat(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Bel Çevresi (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="82"
                value={mWaist}
                onChange={(e) => setMWaist(e.target.value)}
              />
            </label>
          </div>

          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Göğüs (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="102"
                value={mChest}
                onChange={(e) => setMChest(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Kol / Biceps (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="38"
                value={mArm}
                onChange={(e) => setMArm(e.target.value)}
              />
            </label>
          </div>

          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Bacak (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="58"
                value={mThigh}
                onChange={(e) => setMThigh(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Not (Opsiyonel)</span>
              <Input
                placeholder="Sabah aç karnına"
                value={mNote}
                onChange={(e) => setMNote(e.target.value)}
              />
            </label>
          </div>
        </div>
      </Modal>
    </div>
  );
}
