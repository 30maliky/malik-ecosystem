import { useMemo } from "react";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Clock,
  Dumbbell,
  Library,
  Play,
  Sparkles,
  Trophy,
  User
} from "lucide-react";
import { Badge, Button, Card, EmptyState, useToast } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import {
  createSessionFromRoutine,
  estimateRoutineDurationMin
} from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import type { GymRoutine } from "../types";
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
  const day = d.getDay();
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

  const weekSummary = useMemo(() => {
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    const monday = startOfWeekMonday(today);
    const weekStartMs = monday.getTime();
    const weekEndMs = weekStartMs + 7 * 86_400_000;

    const trainedDays = new Set<string>();
    let weekWorkouts = 0;
    let weekVolume = 0;

    for (const w of data.workouts) {
      const ms = Date.parse(w.finishedAt);
      if (!Number.isFinite(ms)) continue;
      if (ms >= weekStartMs && ms < weekEndMs) {
        weekWorkouts += 1;
        weekVolume += w.totalVolume || 0;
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

    return { days, weekWorkouts, weekVolume };
  }, [data.workouts]);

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
  const totalPRs = data.workouts.reduce((a, w) => a + (w.prCount || 0), 0);

  async function handleQuickStart(routine: GymRoutine) {
    const next = createSessionFromRoutine(routine, data.workouts);
    await gymActions.setActiveSession(next);
    toast({ variant: "success", title: "Antrenman başlatıldı", description: routine.name });
    ctx.navigate("workout");
  }

  return (
    <div className="gym-page">
      {/* 1. Top Summary Card */}
      <Card
        variant="summary"
        progress={weeklyPct}
        progressLabel={`${weekSummary.weekWorkouts}/${weeklyGoal}`}
        title={
          data.activeSession
            ? `Devam ediyor: ${data.activeSession.name}`
            : weekSummary.weekWorkouts >= weeklyGoal
              ? "Haftalık hedefin tamamlandı"
              : `Bu hafta ${weekSummary.weekWorkouts} / ${weeklyGoal} antrenman`
        }
        description={
          data.activeSession && activeStats
            ? `${activeStats.completedSets}/${activeStats.totalSets} set · ${formatVolume(activeStats.totalVolume, unit)}`
            : `${data.workouts.length} toplam seans · ${data.routines.length} program`
        }
        metrics={[
          {
            label: "HAFTALIK HACİM",
            value: formatVolume(weekSummary.weekVolume, unit),
            tone: weekSummary.weekVolume > 0 ? "accent" : "default"
          },
          {
            label: "TOPLAM PR",
            value: String(totalPRs),
            tone: totalPRs > 0 ? "success" : "default"
          },
          {
            label: "KİLO",
            value: latestWeight ? `${latestWeight.weightKg} ${unit}` : "—",
            tone: "default"
          }
        ]}
        onClick={() => ctx.navigate("workout")}
        tooltip={
          data.activeSession
            ? "Devam eden antrenmana dönmek için tıkla"
            : "Canlı antrenman ekranına geçmek için tıkla"
        }
      />

      {/* 2. Tight, Zero-Dead-Space 2-Column Main Grid */}
      <div className="gym-dash-layout">
        {/* Left: Next / Active Workout (Single clean header, 2-col compact exercise list) */}
        <section className="gym-panel">
          {data.activeSession && activeStats ? (
            <>
              <div className="gym-panel-head">
                <div>
                  <div className="gym-routine-card-title-wrap">
                    <h2 className="gym-panel-title">{data.activeSession.name}</h2>
                    <Badge variant="accent" dot>
                      Canlı
                    </Badge>
                  </div>
                  <p className="gym-panel-desc">
                    {data.activeSession.exercises.length} hareket · {activeStats.completedSets}/
                    {activeStats.totalSets} set · {formatVolume(activeStats.totalVolume, unit)}
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Play size={13} />}
                  onClick={() => ctx.navigate("workout")}
                >
                  Devam Et
                </Button>
              </div>
              <div className="gym-dash-ex-grid">
                {data.activeSession.exercises.slice(0, 6).map((wex, idx) => {
                  const ex = findExerciseInCatalogue(wex.exerciseId, data.customExercises);
                  const done = wex.sets.filter((s) => s.done).length;
                  return (
                    <div key={wex.id} className="gym-dash-ex-item">
                      <span className="gym-routine-ex-idx">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="gym-routine-ex-name">
                        {ex ? capitalizeFirst(ex.n) : wex.exerciseId}
                      </span>
                      <span className="gym-routine-ex-spec">
                        {done}/{wex.sets.length}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : suggestedRoutine ? (
            <>
              <div className="gym-panel-head">
                <div>
                  <div className="gym-routine-card-title-wrap">
                    <h2 className="gym-panel-title">{suggestedRoutine.name}</h2>
                    {suggestedRoutine.split && (
                      <Badge variant="neutral">{suggestedRoutine.split}</Badge>
                    )}
                  </div>
                  <p className="gym-panel-desc">
                    Sıradaki seans · {suggestedRoutine.exercises.length} hareket ·{" "}
                    <Clock size={11} style={{ verticalAlign: "-1px" }} /> ~
                    {estimateRoutineDurationMin(suggestedRoutine.exercises)} dk
                  </p>
                </div>
                <div className="gym-tags-row">
                  <Button variant="ghost" size="sm" onClick={() => ctx.navigate("workout")}>
                    Değiştir
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Play size={13} />}
                    onClick={() => void handleQuickStart(suggestedRoutine)}
                  >
                    Başlat
                  </Button>
                </div>
              </div>

              <div className="gym-dash-ex-grid">
                {suggestedRoutine.exercises.slice(0, 6).map((item, idx) => {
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
            </>
          ) : (
            <div className="gym-panel-body">
              <EmptyState
                icon={<Sparkles size={22} strokeWidth={1.6} />}
                title="Başlamak için bir program seç"
                description="Hazır PPL, Upper/Lower veya Full Body şablonlarından tek tıkla ekleyebilirsin."
                action={
                  <div className="gym-tags-row">
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<CalendarDays size={14} />}
                      onClick={() => ctx.navigate("routines")}
                    >
                      Şablonlara Bak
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
            </div>
          )}
        </section>

        {/* Right: Compact Weekly Strip + Clean Flat Shortcut Panel (No Dead Height, No Nested Boxes) */}
        <div className="gym-dash-side-col">
          <section className="gym-panel">
            <div className="gym-panel-head gym-panel-head-compact">
              <h2 className="gym-panel-title">Haftalık Ritim</h2>
              <span className="gym-routine-meta">
                {weekSummary.weekWorkouts}/{weeklyGoal} gün
              </span>
            </div>
            <div className="gym-panel-body gym-panel-body-compact">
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
            </div>
          </section>

          <section className="gym-panel">
            <div className="gym-quick-nav-flat">
              <button
                type="button"
                className="gym-quick-nav-row"
                onClick={() => ctx.navigate("stats")}
              >
                <Activity size={14} className="gym-rest-ico" />
                <span>İstatistikler & Yapısal Denge</span>
                <ArrowRight size={13} className="gym-rest-ico-muted" />
              </button>
              <button
                type="button"
                className="gym-quick-nav-row"
                onClick={() => ctx.navigate("profile")}
              >
                <User size={14} className="gym-rest-ico" />
                <span>Profil, Vücut & Kılavuz</span>
                <ArrowRight size={13} className="gym-rest-ico-muted" />
              </button>
              <button
                type="button"
                className="gym-quick-nav-row"
                onClick={() => ctx.navigate("exercises")}
              >
                <Library size={14} className="gym-rest-ico" />
                <span>Kasları Keşfet & 6.554 Egzersiz</span>
                <ArrowRight size={13} className="gym-rest-ico-muted" />
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* 3. Recent Workouts (Only when workouts exist) */}
      {data.workouts.length > 0 && (
        <section className="gym-panel">
          <div className="gym-panel-head gym-panel-head-compact">
            <h2 className="gym-panel-title">Son Antrenmanlar</h2>
            <Button
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight size={13} />}
              onClick={() => ctx.navigate("stats")}
            >
              Tümü
            </Button>
          </div>
          <div className="gym-recent-list">
            {data.workouts.slice(0, 3).map((w) => (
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
        </section>
      )}
    </div>
  );
}
