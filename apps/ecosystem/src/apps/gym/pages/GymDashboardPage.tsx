import { useMemo } from "react";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Dumbbell,
  Flame,
  Minus,
  Play,
  Plus,
  Sparkles,
  Trophy
} from "lucide-react";
import { Badge, Button, Card, EmptyState, useToast } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import {
  createSessionFromRoutine,
  estimateRoutineDurationMin
} from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import { labelTarget, type GymRoutine } from "../types";
import {
  buildExerciseBestMap,
  computeSessionStats,
  formatDurationClock,
  formatVolume
} from "../workoutStats";
import "../gym.css";

const DAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

function startOfWeekMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short"
  });
}

function capitalizeFirst(str: string): string {
  if (!str) return "";
  return str.charAt(0).toLocaleUpperCase("tr-TR") + str.slice(1);
}

export function GymDashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { data } = useGymStore();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const weeklyGoal = Math.max(1, Math.min(7, data.settings.weeklyGoal || 4));
  const bestMap = useMemo(() => buildExerciseBestMap(data.workouts), [data.workouts]);

  // Current week Mon..Sun dates & trained flags
  const weekSummary = useMemo(() => {
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    const monday = startOfWeekMonday(today);
    const weekStartMs = monday.getTime();
    const weekEndMs = weekStartMs + 7 * 86_400_000;

    const trainedDays = new Set<string>();
    let weekWorkouts = 0;
    let weekVolume = 0;
    let weekPRs = 0;

    for (const w of data.workouts) {
      const ms = Date.parse(w.finishedAt);
      if (!Number.isFinite(ms)) continue;
      if (ms >= weekStartMs && ms < weekEndMs) {
        weekWorkouts += 1;
        weekVolume += w.totalVolume || 0;
        weekPRs += w.prCount || 0;
        trainedDays.add(toLocalDateKey(new Date(ms)));
      }
    }

    const days = DAY_LABELS.map((label, idx) => {
      const d = new Date(weekStartMs + idx * 86_400_000);
      const key = toLocalDateKey(d);
      return {
        label,
        key,
        trained: trainedDays.has(key),
        isToday: key === todayKey
      };
    });

    return { days, weekWorkouts, weekVolume, weekPRs };
  }, [data.workouts]);

  // Last 14 days muscle set distribution
  const muscleDistribution = useMemo(() => {
    const cutoffMs = Date.now() - 14 * 86_400_000;
    const counts = new Map<string, number>();

    for (const w of data.workouts) {
      const ms = Date.parse(w.finishedAt);
      if (!Number.isFinite(ms) || ms < cutoffMs) continue;
      for (const wex of w.exercises) {
        const ex = findExerciseInCatalogue(wex.exerciseId, data.customExercises);
        const target = ex ? labelTarget(ex.tg) : "Diğer";
        const workingSets = wex.sets.filter((s) => s.done && s.kind !== "warmup").length;
        if (workingSets > 0) {
          counts.set(target, (counts.get(target) ?? 0) + workingSets);
        }
      }
    }

    const sorted = Array.from(counts.entries())
      .map(([muscle, sets]) => ({ muscle, sets }))
      .sort((a, b) => b.sets - a.sets)
      .slice(0, 6);

    const maxSets = sorted[0]?.sets ?? 1;
    return { items: sorted, maxSets };
  }, [data.workouts, data.customExercises]);

  // Suggest next routine (rotates after the last finished routineId)
  const suggestedRoutine: GymRoutine | null = useMemo(() => {
    if (data.routines.length === 0) return null;
    const lastWithRoutine = data.workouts.find((w) => w.routineId);
    if (!lastWithRoutine?.routineId) return data.routines[0] ?? null;
    const idx = data.routines.findIndex((r) => r.id === lastWithRoutine.routineId);
    if (idx === -1) return data.routines[0] ?? null;
    return data.routines[(idx + 1) % data.routines.length] ?? data.routines[0] ?? null;
  }, [data.routines, data.workouts]);

  const activeStats = useMemo(() => {
    if (!data.activeSession) return null;
    return computeSessionStats(data.activeSession, bestMap);
  }, [data.activeSession, bestMap]);

  const latestWeight = data.bodyEntries[0];
  const weeklyPct = Math.min(100, Math.round((weekSummary.weekWorkouts / weeklyGoal) * 100));

  async function handleQuickStart(routine: GymRoutine) {
    const next = createSessionFromRoutine(routine, data.workouts);
    await gymActions.setActiveSession(next);
    toast({ variant: "success", title: "Antrenman başlatıldı", description: routine.name });
    ctx.navigate("workout");
  }

  async function handleWeeklyGoalDelta(delta: number) {
    const next = Math.max(1, Math.min(7, weeklyGoal + delta));
    if (next === weeklyGoal) return;
    await gymActions.updateSettings({ weeklyGoal: next });
  }

  return (
    <div className="gym-page">
      {/* Summary Hero Card (Card variant="summary" — clickable with custom tooltip) */}
      <Card
        variant="summary"
        progress={weeklyPct}
        progressLabel={`${weekSummary.weekWorkouts}/${weeklyGoal}`}
        title={
          data.activeSession
            ? `Devam eden antrenman: ${data.activeSession.name}`
            : weekSummary.weekWorkouts >= weeklyGoal
              ? "Haftalık antrenman hedefine ulaştın"
              : `Bu hafta ${weekSummary.weekWorkouts} / ${weeklyGoal} antrenman`
        }
        description={
          data.activeSession && activeStats
            ? `${activeStats.completedSets}/${activeStats.totalSets} set tamamlandı · ${formatVolume(activeStats.totalVolume, unit)}`
            : `${data.workouts.length} toplam antrenman · ${data.routines.length} kayıtlı program · 6.554 egzersiz hazır`
        }
        metrics={[
          {
            label: "HAFTALIK HACİM",
            value: formatVolume(weekSummary.weekVolume, unit),
            tone: weekSummary.weekVolume > 0 ? "accent" : "default"
          },
          {
            label: "TOPLAM PR",
            value: bestMap.size > 0 ? `${data.workouts.reduce((a, w) => a + (w.prCount || 0), 0)}` : "0",
            tone: weekSummary.weekPRs > 0 ? "success" : "default"
          },
          {
            label: "GÜNCEL KİLO",
            value: latestWeight ? `${latestWeight.weightKg} ${unit}` : "—",
            tone: "default"
          }
        ]}
        onClick={() => ctx.navigate("workout")}
        tooltip={
          data.activeSession
            ? "Devam eden antrenmana dönmek için tıkla"
            : "Canlı antrenman ekranına gitmek için tıkla"
        }
      />

      {/* Main 2-Column Overview Grid */}
      <div className="gym-dash-grid">
        {/* Left: Active Session or Suggested Next Routine */}
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <h2 className="gym-panel-title">
                {data.activeSession ? "Aktif Antrenman" : "Sıradaki Antrenman"}
              </h2>
              <p className="gym-panel-desc">
                {data.activeSession
                  ? "Kaldığın yerden devam et"
                  : "Program sırasına göre önerilen seans"}
              </p>
            </div>
            {data.activeSession ? (
              <Badge variant="accent" dot>
                Canlı
              </Badge>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => ctx.navigate("routines")}>
                Programlar
              </Button>
            )}
          </div>

          <div className="gym-panel-body">
            {data.activeSession && activeStats ? (
              <div className="gym-dash-next">
                <div className="gym-dash-next-title">{data.activeSession.name}</div>
                <div className="gym-routine-meta">
                  <span>{data.activeSession.exercises.length} hareket</span>
                  <span>·</span>
                  <span>
                    {activeStats.completedSets}/{activeStats.totalSets} set tamamlandı
                  </span>
                  <span>·</span>
                  <span>{formatVolume(activeStats.totalVolume, unit)}</span>
                </div>
                <div className="gym-dash-next-actions">
                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<Play size={14} />}
                    onClick={() => ctx.navigate("workout")}
                  >
                    Antrenmana Devam Et
                  </Button>
                </div>
              </div>
            ) : suggestedRoutine ? (
              <div className="gym-dash-next">
                <div className="gym-routine-card-title-wrap">
                  <span className="gym-dash-next-title">{suggestedRoutine.name}</span>
                  {suggestedRoutine.split && (
                    <Badge variant="neutral">{suggestedRoutine.split}</Badge>
                  )}
                </div>
                <div className="gym-routine-meta">
                  <span>{suggestedRoutine.exercises.length} hareket</span>
                  <span>·</span>
                  <span>
                    {suggestedRoutine.exercises.reduce((a, e) => a + e.sets, 0)} set
                  </span>
                  <span>·</span>
                  <span className="gym-routine-meta-ico">
                    <Clock size={12} /> ~{estimateRoutineDurationMin(suggestedRoutine.exercises)} dk
                  </span>
                </div>

                <div className="gym-dash-ex-preview">
                  {suggestedRoutine.exercises.slice(0, 5).map((item, idx) => {
                    const ex = findExerciseInCatalogue(item.exerciseId, data.customExercises);
                    return (
                      <div key={`${item.exerciseId}-${idx}`} className="gym-dash-ex-line">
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
                  {suggestedRoutine.exercises.length > 5 && (
                    <div className="gym-dash-more">
                      +{suggestedRoutine.exercises.length - 5} hareket daha
                    </div>
                  )}
                </div>

                <div className="gym-dash-next-actions">
                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<Play size={14} />}
                    onClick={() => void handleQuickStart(suggestedRoutine)}
                  >
                    Antrenmanı Başlat
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => ctx.navigate("workout")}
                  >
                    Farklı Seç
                  </Button>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<Sparkles size={24} strokeWidth={1.6} />}
                title="Henüz program eklemedin"
                description="Hazır PPL, Upper/Lower veya Full Body şablonlarından birini ekleyip ilk antrenmanına başla."
                action={
                  <div className="gym-tags-row">
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<CalendarDays size={14} />}
                      onClick={() => ctx.navigate("routines")}
                    >
                      Şablonlara Göz At
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Play size={14} />}
                      onClick={() => ctx.navigate("workout")}
                    >
                      Boş Başlat
                    </Button>
                  </div>
                }
              />
            )}
          </div>
        </section>

        {/* Right: Weekly Strip + 14-Day Muscle Volume */}
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <h2 className="gym-panel-title">Haftalık Ritim & Kas Dağılımı</h2>
              <p className="gym-panel-desc">Bu haftaki günlerin ve son 14 gün çalışma setleri</p>
            </div>
            <div className="gym-goal-stepper" aria-label="Haftalık hedef">
              <button
                type="button"
                className="gym-goal-btn"
                disabled={weeklyGoal <= 1}
                onClick={() => void handleWeeklyGoalDelta(-1)}
                aria-label="Hedefi azalt"
              >
                <Minus size={12} />
              </button>
              <span className="gym-goal-val">Hedef: {weeklyGoal}g</span>
              <button
                type="button"
                className="gym-goal-btn"
                disabled={weeklyGoal >= 7}
                onClick={() => void handleWeeklyGoalDelta(1)}
                aria-label="Hedefi artır"
              >
                <Plus size={12} />
              </button>
            </div>
          </div>

          <div className="gym-panel-body gym-dash-right-body">
            {/* 7-day strip */}
            <div className="gym-week-strip">
              {weekSummary.days.map((d) => (
                <div
                  key={d.key}
                  className={`gym-week-day ${d.trained ? "is-trained" : ""} ${
                    d.isToday ? "is-today" : ""
                  }`}
                >
                  <span className="gym-week-day-lbl">{d.label}</span>
                  <span className="gym-week-day-dot" aria-hidden="true" />
                </div>
              ))}
            </div>

            {/* Muscle volume bars */}
            <div className="gym-muscle-section">
              <div className="gym-ex-section-lbl">SON 14 GÜN · HEDEF KAS SETLERİ</div>
              {muscleDistribution.items.length === 0 ? (
                <div className="gym-editor-empty">
                  İlk antrenmanını tamamladığında çalıştırdığın kas gruplarının set dağılımı burada
                  görünecek.
                </div>
              ) : (
                <div className="gym-muscle-bars">
                  {muscleDistribution.items.map((row) => {
                    const pct = Math.max(8, Math.round((row.sets / muscleDistribution.maxSets) * 100));
                    return (
                      <div key={row.muscle} className="gym-muscle-row">
                        <div className="gym-muscle-row-head">
                          <span className="gym-muscle-name">{row.muscle}</span>
                          <span className="gym-muscle-sets">{row.sets} set</span>
                        </div>
                        <div className="gym-muscle-track">
                          <div className="gym-muscle-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom: Recent Workouts */}
      <section className="gym-panel">
        <div className="gym-panel-head">
          <div>
            <h2 className="gym-panel-title">Son Antrenmanlar</h2>
            <p className="gym-panel-desc">Tamamlanan son seansların ve hacim özetleri</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            rightIcon={<ArrowRight size={13} />}
            onClick={() => ctx.navigate("history")}
          >
            Tüm Geçmiş
          </Button>
        </div>

        {data.workouts.length === 0 ? (
          <div className="gym-panel-body">
            <div className="gym-editor-empty">
              Henüz tamamlanmış antrenman yok. Canlı antrenmanı bitirdiğinde kayıtların burada ve
              Firebase ile telefonunda anlık eşitlenir.
            </div>
          </div>
        ) : (
          <div className="gym-recent-list">
            {data.workouts.slice(0, 5).map((w) => (
              <button
                key={w.id}
                type="button"
                className="gym-recent-row"
                onClick={() => ctx.navigate("history")}
              >
                <div className="gym-recent-left">
                  <div className="gym-recent-ico">
                    <Dumbbell size={15} strokeWidth={1.7} />
                  </div>
                  <div className="gym-recent-copy">
                    <span className="gym-recent-title">{w.name}</span>
                    <span className="gym-recent-sub">
                      {formatShortDate(w.finishedAt)} · {formatDurationClock(w.durationSec)} ·{" "}
                      {w.totalSets} set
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
        )}
      </section>

      {/* Quick Nav Footer Strip */}
      {data.workouts.length > 0 && weekSummary.weekPRs > 0 && (
        <div className="gym-pr-banner">
          <Flame size={15} className="gym-rest-ico" />
          <span>Bu hafta toplam {weekSummary.weekPRs} yeni kişisel rekor (PR) kırdın.</span>
        </div>
      )}
    </div>
  );
}
