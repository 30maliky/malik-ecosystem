import { useMemo, useState } from "react";
import { Activity, Clock, Dumbbell, Play, Trash2, Trophy } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  Modal,
  SegmentedControl,
  Select,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import { getExerciseProgression } from "../gymAnalytics";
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
          <linearGradient id="gymHistGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={padY} x2={W - padX} y2={padY} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H / 2} x2={W - padX} y2={H / 2} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="var(--border)" />
        <path d={areaD} fill="url(#gymHistGrad)" />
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

export function GymHistoryPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { data, catalogueReady } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const [selectedExId, setSelectedExId] = useState("");
  const [exChartMetric, setExChartMetric] = useState<"orm" | "maxWeight" | "volume">("orm");
  const [selectedWorkout, setSelectedWorkout] = useState<GymWorkoutLog | null>(null);

  const prRecords = useMemo(() => {
    const map = buildExerciseBestMap(data.workouts);
    return Array.from(map.entries())
      .map(([exerciseId, best]) => ({
        exerciseId,
        exercise: findExerciseInCatalogue(exerciseId, data.customExercises),
        ...best
      }))
      .sort((a, b) => b.best1RM - a.best1RM);
  }, [data.workouts, data.customExercises, catalogueReady]);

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

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · KAYITLAR"
        title="Geçmiş & Kişisel Rekorlar"
        description="Tamamladığın tüm antrenmanlar, kişisel rekorların (PR) ve hareket bazlı güç ilerlemen."
      />

      {data.workouts.length === 0 ? (
        <EmptyState
          icon={<Activity size={28} strokeWidth={1.6} />}
          title="Henüz tamamlanmış antrenman yok"
          description="İlk antrenmanını bitirdiğinde tüm kayıtların, PR'ların ve 1RM eğrilerin burada listelenir."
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
        <div className="gym-body-stack">
          {/* Workout History List */}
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
                      variant="danger"
                      size="sm"
                      iconOnly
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

          {/* Exercise Progression */}
          {loggedExerciseOptions.length > 0 && (
            <section className="gym-panel">
              <div className="gym-panel-head">
                <div>
                  <h2 className="gym-panel-title">Egzersiz İlerlemesi</h2>
                  <p className="gym-panel-desc">Zaman içi tahmini 1RM, maksimum ağırlık ve hacim</p>
                </div>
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
              </div>
              <div className="gym-panel-body gym-editor-stack">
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
              </div>
            </section>
          )}

          {/* Personal Records */}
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
