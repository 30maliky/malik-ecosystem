import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { Badge, Button, Card, SegmentedControl, Tooltip } from "@malik/ui";
import { ActivityHeatmap } from "../components/ActivityHeatmap";
import { MuscleBodyMap } from "../components/MuscleBodyMap";
import {
  buildYearHeatmap,
  computeMuscleFatigue,
  computeMuscleStrength,
  computeStructuralBalance,
  computeWeeklyMuscleSets,
  formatWeekLabel,
  startOfWeekMondayMs
} from "../gymAnalytics";
import { useGymStore } from "../store";
import { formatVolume } from "../workoutStats";
import "../gym.css";

function formatHoursMin(totalMin: number): string {
  if (totalMin < 60) return `${totalMin} dk`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} sa ${m} dk` : `${h} sa`;
}

export function GymStatsPage() {
  const { data, catalogueReady } = useGymStore();
  const unit = data.settings.weightUnit;
  const silhouette = data.settings.bodySilhouette ?? "male";

  const [heatmapMetric, setHeatmapMetric] = useState<"duration" | "volume">("duration");
  const [muscleMode, setMuscleMode] = useState<"sets" | "fatigue" | "strength">("sets");
  const [weekOffset, setWeekOffset] = useState(0);
  const [showAllMuscles, setShowAllMuscles] = useState(false);

  const heatmap = useMemo(
    () => buildYearHeatmap(data.workouts, heatmapMetric, 52),
    [data.workouts, heatmapMetric]
  );

  const balancePairs = useMemo(
    () => computeStructuralBalance(data.workouts, data.customExercises, 28),
    [data.workouts, data.customExercises, catalogueReady]
  );

  const selectedWeekStartMs = useMemo(() => {
    const base = startOfWeekMondayMs(new Date());
    return base + weekOffset * 7 * 86_400_000;
  }, [weekOffset]);

  const weeklyMuscles = useMemo(
    () => computeWeeklyMuscleSets(data.workouts, data.customExercises, selectedWeekStartMs),
    [data.workouts, data.customExercises, selectedWeekStartMs, catalogueReady]
  );

  const fatigueMuscles = useMemo(
    () => computeMuscleFatigue(data.workouts, data.customExercises),
    [data.workouts, data.customExercises, catalogueReady]
  );

  const strengthMuscles = useMemo(
    () => computeMuscleStrength(data.workouts, data.customExercises),
    [data.workouts, data.customExercises, catalogueReady]
  );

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
        description="52 haftalık aktivite haritası, yapısal denge ve anatomik kas analitiği tek ekranda."
      />

      <div className="gym-body-stack">
        {/* Top KPI Strip */}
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
            <ActivityHeatmap data={heatmap} unit={unit} />
          </div>
        </section>

        {/* Structural Balance */}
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
                    <div className="gym-balance-left" style={{ width: `${pair.leftPct}%` }} />
                  )}
                  <div className="gym-balance-mid" aria-hidden="true" />
                </div>

                <p className="gym-balance-advice">{pair.advice}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Muscle Analytics */}
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <h2 className="gym-panel-title">Kas Analitiği</h2>
              <p className="gym-panel-desc">
                {muscleMode === "sets"
                  ? "Haftalık etkili çalışma setleri ve hipertrofi hedef aralıkları"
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
                  variant="secondary"
                  size="sm"
                  iconOnly
                  onClick={() => setWeekOffset((w) => w - 1)}
                  aria-label="Önceki hafta"
                >
                  <ChevronLeft size={15} />
                </Button>
                <span className="gym-week-nav-label">{formatWeekLabel(selectedWeekStartMs)}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  iconOnly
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
                        <Tooltip content={`Optimal aralık: ${row.lo}–${row.hi} set`} placement="top">
                          <div
                            className="gym-target-zone"
                            style={{ left: `${loPct}%`, width: `${hiPct - loPct}%` }}
                          />
                        </Tooltip>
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
                variant="secondary"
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
    </div>
  );
}
