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
  Scale,
  Trash2,
  Trophy
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  SegmentedControl,
  Select,
  Tabs,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import { MuscleBodyMap } from "../components/MuscleBodyMap";
import {
  buildYearHeatmap,
  computeMuscleFatigue,
  computeMuscleStrength,
  computeStructuralBalance,
  computeWeeklyMuscleSets,
  formatWeekLabel,
  getExerciseProgression,
  startOfWeekMondayMs
} from "../gymAnalytics";
import { gymActions, useGymStore } from "../store";
import { labelEquipment, labelTarget, type GymWorkoutLog } from "../types";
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

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short"
  });
}

function formatHoursMin(totalMin: number): string {
  if (totalMin < 60) return `${totalMin} dk`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} sa ${m} dk` : `${h} sa`;
}

function ProgressionChart({
  series,
  unit
}: {
  series: { label: string; value: number }[];
  unit: string;
}) {
  if (series.length < 2) return null;
  const vals = series.map((p) => p.value);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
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

  const coords = series.map((p, idx) => ({
    x: padX + (idx / Math.max(1, series.length - 1)) * innerW,
    y: padY + (1 - (p.value - yMin) / span) * innerH,
    ...p
  }));

  const lineD = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaD = `${lineD} L ${(coords[coords.length - 1]?.x ?? W).toFixed(1)} ${(H - padY).toFixed(1)} L ${padX} ${(H - padY).toFixed(1)} Z`;

  return (
    <div className="gym-weight-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="gym-weight-chart" role="img" aria-label="İlerleme grafiği">
        <defs>
          <linearGradient id="gymStatsGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={padY} x2={W - padX} y2={padY} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H / 2} x2={W - padX} y2={H / 2} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="var(--border)" />
        <path d={areaD} fill="url(#gymStatsGrad)" />
        <path
          d={lineD}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coords.map((c, idx) => (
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

export function GymStatsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const silhouette = data.settings.bodySilhouette ?? "male";

  const [activeTab, setActiveTab] = useState("overview");
  const [heatmapMetric, setHeatmapMetric] = useState<"duration" | "volume">("duration");
  const [muscleMode, setMuscleMode] = useState<"sets" | "fatigue" | "strength">("sets");
  const [weekOffset, setWeekOffset] = useState(0);
  const [showAllMuscles, setShowAllMuscles] = useState(false);
  const [selectedExId, setSelectedExId] = useState("");
  const [exChartMetric, setExChartMetric] = useState<"orm" | "maxWeight" | "volume">("orm");
  const [selectedWorkout, setSelectedWorkout] = useState<GymWorkoutLog | null>(null);

  const heatmap = useMemo(
    () => buildYearHeatmap(data.workouts, heatmapMetric, 52),
    [data.workouts, heatmapMetric]
  );

  const balancePairs = useMemo(
    () => computeStructuralBalance(data.workouts, data.customExercises, 28),
    [data.workouts, data.customExercises]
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

  const prRecords = useMemo(() => {
    const map = buildExerciseBestMap(data.workouts);
    return Array.from(map.entries())
      .map(([exerciseId, best]) => ({
        exerciseId,
        exercise: findExerciseInCatalogue(exerciseId, data.customExercises),
        ...best
      }))
      .sort((a, b) => b.best1RM - a.best1RM);
  }, [data.workouts, data.customExercises]);

  const loggedExerciseOptions = useMemo(
    () =>
      prRecords
        .map((r) => ({
          value: r.exerciseId,
          label: r.exercise ? capitalizeFirst(r.exercise.n) : r.exerciseId,
          badge: `${r.best1RM} ${unit}`
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "tr")),
    [prRecords, unit]
  );

  const activeExerciseId = selectedExId || loggedExerciseOptions[0]?.value || "";
  const exerciseProgress = useMemo(
    () => (activeExerciseId ? getExerciseProgression(data.workouts, activeExerciseId) : []),
    [data.workouts, activeExerciseId]
  );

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

  const visibleMuscleCount = showAllMuscles ? 13 : 6;

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · ANALİTİK"
        title="İstatistikler"
        description="52 haftalık aktivite haritası, yapısal denge, anatomik kas hacmi/yorgunluk ve 1RM güç eğrileri."
        actions={
          <Button
            variant="secondary"
            size="md"
            leftIcon={<Scale size={14} />}
            onClick={() => ctx.navigate("profile")}
          >
            Profil & Vücut
          </Button>
        }
      />

      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "overview", label: "Genel & Denge" },
          { id: "muscles", label: "Kas Analitiği" },
          { id: "lifts", label: "Kaldırışlar & Geçmiş", badge: data.workouts.length }
        ]}
      />

      {/* ===== TAB 1: OVERVIEW + 52-WEEK HEATMAP + STRUCTURAL BALANCE ===== */}
      {activeTab === "overview" && (
        <div className="gym-body-stack">
          <div className="gym-kpi-grid">
            <div className="gym-kpi-card">
              <span className="gym-ex-meta-lbl">TOPLAM ANTRENMAN</span>
              <span className="gym-kpi-val">{heatmap.totalWorkouts}</span>
              <span className="gym-kpi-sub">Kayıtlı tüm seanslar</span>
            </div>
            <div className="gym-kpi-card">
              <span className="gym-ex-meta-lbl">TOPLAM SÜRE</span>
              <span className="gym-kpi-val">{formatHoursMin(heatmap.totalDurationMin)}</span>
              <span className="gym-kpi-sub">Salonda geçirilen zaman</span>
            </div>
            <div className="gym-kpi-card">
              <span className="gym-ex-meta-lbl">TOPLAM HACİM</span>
              <span className="gym-kpi-val">{formatVolume(heatmap.totalVolume, unit)}</span>
              <span className="gym-kpi-sub">Kaldırılan toplam yük</span>
            </div>
            <div className="gym-kpi-card">
              <span className="gym-ex-meta-lbl">HAFTALIK SERİ</span>
              <span className="gym-kpi-val">
                {heatmap.weekStreak} <small>hafta</small>
              </span>
              <span className="gym-kpi-sub">Kesintisiz aktif hafta</span>
            </div>
          </div>

          {/* 52-Week Activity Heatmap */}
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">52 Haftalık Aktivite Haritası</h2>
                <p className="gym-panel-desc">Yıl boyu antrenman sürekliliğin ve yoğunluğun</p>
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
                <span className="gym-routine-meta">Bugün turuncu çerçeveyle işaretlidir</span>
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

          {/* Structural Balance (Push/Pull, Quad/Posterior, Upper/Lower) */}
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">Yapısal Denge (Son 28 Gün)</h2>
                <p className="gym-panel-desc">
                  Kas çiftleri arasındaki set oranı — sakatlık önleme ve simetrik gelişim
                </p>
              </div>
            </div>
            <div className="gym-panel-body gym-balance-grid">
              {balancePairs.map((pair) => (
                <div key={pair.id} className="gym-balance-card">
                  <div className="gym-balance-top">
                    <span className="gym-balance-side">
                      {pair.leftLabel} <strong>{pair.leftSets}</strong>
                    </span>
                    <Badge
                      variant={
                        pair.status === "balanced"
                          ? "success"
                          : pair.status === "empty"
                            ? "neutral"
                            : "warning"
                      }
                    >
                      {pair.status === "balanced"
                        ? "Dengeli"
                        : pair.status === "empty"
                          ? "Veri yok"
                          : "Dengesiz"}
                    </Badge>
                    <span className="gym-balance-side">
                      <strong>{pair.rightSets}</strong> {pair.rightLabel}
                    </span>
                  </div>

                  <div className="gym-balance-track">
                    {pair.status !== "empty" && (
                      <div
                        className="gym-balance-left"
                        style={{ width: `${pair.leftPct}%` }}
                      />
                    )}
                    <div className="gym-balance-mid" aria-hidden="true" />
                  </div>

                  <p className="gym-balance-advice">{pair.advice}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ===== TAB 2: MUSCLE ANALYTICS ===== */}
      {activeTab === "muscles" && (
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <h2 className="gym-panel-title">Kas Analitiği</h2>
              <p className="gym-panel-desc">
                {muscleMode === "sets"
                  ? "Haftalık etkili çalışma setleri (birincil 1.0, yardımcı 0.4) ve hipertrofi hedef aralıkları"
                  : muscleMode === "fatigue"
                    ? "Son 96 saatlik antrenman yüküne göre anlık kas toparlanma yüzdesi"
                    : "Kas grubu bazlı tüm zamanların en yüksek tahmini 1RM haritası"}
              </p>
            </div>
            <SegmentedControl
              value={muscleMode}
              onChange={(v) => setMuscleMode(v === "fatigue" || v === "strength" ? v : "sets")}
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
                <span className="gym-week-nav-label">{formatWeekLabel(selectedWeekStartMs)}</span>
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

            <MuscleBodyMap levels={activeMuscleLevels} silhouette={silhouette} showLegend />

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
      )}

      {/* ===== TAB 3: LIFTS, PRs & WORKOUT HISTORY ===== */}
      {activeTab === "lifts" && (
        <div className="gym-body-stack">
          <section className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h2 className="gym-panel-title">Egzersiz İlerlemesi</h2>
                <p className="gym-panel-desc">Zaman içi tahmini 1RM, maksimum ağırlık ve hacim</p>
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
                    <ProgressionChart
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
                    />
                  ) : (
                    <div className="gym-editor-empty">
                      {exerciseProgress.length === 1
                        ? `Son kayıt (${exerciseProgress[0]?.label}): ${exerciseProgress[0]?.bestSet} ${unit} (1RM ~${exerciseProgress[0]?.orm} ${unit}). Grafik için en az 2 seans gerekli.`
                        : "Bu hareket için henüz ağırlıklı çalışma seti kaydedilmedi."}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {prRecords.length > 0 && (
            <section className="gym-panel">
              <div className="gym-panel-head">
                <div>
                  <h2 className="gym-panel-title">Kişisel Rekorlar (PR)</h2>
                  <p className="gym-panel-desc">En yüksek tahmini 1RM değerlerin</p>
                </div>
              </div>
              <div className="gym-panel-body">
                <div className="gym-pr-grid">
                  {prRecords.slice(0, 9).map((rec) => (
                    <div key={rec.exerciseId} className="gym-pr-card">
                      <div className="gym-pr-card-top">
                        <span className="gym-pr-card-name">
                          {rec.exercise ? capitalizeFirst(rec.exercise.n) : rec.exerciseId}
                        </span>
                        <span className="gym-pr-1rm">
                          {rec.best1RM} {unit}
                        </span>
                      </div>
                      <div className="gym-pr-card-sub">
                        <span>
                          {rec.bestWeight} {unit} × {rec.bestReps}
                        </span>
                        <span>·</span>
                        <span>{formatShortDate(rec.lastDate)}</span>
                      </div>
                      {rec.exercise && (
                        <div className="gym-ex-card-tags">
                          <span className="gym-ex-tag is-target">
                            {labelTarget(rec.exercise.tg)}
                          </span>
                          <span className="gym-ex-tag">{labelEquipment(rec.exercise.eq)}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {data.workouts.length === 0 ? (
            <EmptyState
              icon={<Activity size={26} strokeWidth={1.6} />}
              title="Henüz tamamlanmış antrenman yok"
              description="İlk antrenmanını bitirdiğinde tüm kayıtların burada listelenir."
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
    </div>
  );
}
