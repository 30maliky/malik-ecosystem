import { useMemo } from "react";
import { ArrowRight, Check, Clock, Dumbbell, Play, Trophy } from "lucide-react";
import { Badge, Button, Card, useToast } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import {
  createSessionFromRoutine,
  estimateRoutineDurationMin
} from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import { GYM_WEEKDAYS, type GymRoutine } from "../types";
import {
  buildExerciseBestMap,
  computeSessionStats,
  formatDurationClock,
  formatVolume
} from "../workoutStats";
import "../gym.css";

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
    const todayIso = toLocalDateKey(today);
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

    const days = GYM_WEEKDAYS.map((wd, idx) => {
      const d = new Date(weekStartMs + idx * 86_400_000);
      const iso = toLocalDateKey(d);
      return {
        key: wd.key,
        short: wd.short,
        dayNum: d.getDate(),
        trained: trainedDays.has(iso),
        isToday: iso === todayIso
      };
    });

    return { days, weekWorkouts, weekVolume };
  }, [data.workouts]);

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
      {/* 1. Executive Summary Hero */}
      <Card
        variant="summary"
        progress={weeklyPct}
        progressLabel={`${weekSummary.weekWorkouts}/${weeklyGoal}`}
        title={
          data.activeSession
            ? `Devam ediyor: ${data.activeSession.name}`
            : `Bu hafta ${weekSummary.weekWorkouts} / ${weeklyGoal} antrenman`
        }
        description={
          data.activeSession && activeStats
            ? `${activeStats.completedSets}/${activeStats.totalSets} set tamamlandı · ${formatVolume(activeStats.totalVolume, unit)}`
            : `${data.workouts.length} toplam seans · ${data.routines.length} kayıtlı program`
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
          data.activeSession ? "Devam eden antrenmana dön" : "Canlı antrenman ekranına git"
        }
      />

      {/* 2. Ultra-Clean 7-Day Activity Rhythm (Zero Scroll on Mobile) */}
      <section className="gym-panel">
        <div className="gym-panel-head gym-panel-head-compact">
          <div className="gym-routine-card-title-wrap">
            <h2 className="gym-panel-title">Bu Hafta</h2>
            <span className="gym-routine-meta">
              {weekSummary.weekWorkouts}/{weeklyGoal} hedef
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            rightIcon={<ArrowRight size={13} />}
            onClick={() => ctx.navigate("stats")}
          >
            İstatistikler
          </Button>
        </div>
        <div className="gym-dash-rhythm-strip">
          {weekSummary.days.map((d) => (
            <div
              key={d.key}
              className={`gym-dash-rhythm-cell ${d.isToday ? "is-today" : ""} ${
                d.trained ? "is-trained" : ""
              }`}
            >
              <span className="gym-dash-rhythm-day">{d.short}</span>
              <span className="gym-dash-rhythm-dot">
                {d.trained ? <Check size={11} strokeWidth={3} /> : d.dayNum}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Active Session OR Quick-Start Programs */}
      {data.activeSession && activeStats ? (
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <div className="gym-routine-card-title-wrap">
                <h2 className="gym-panel-title">{data.activeSession.name}</h2>
                <Badge variant="accent" dot>
                  Devam Ediyor
                </Badge>
              </div>
              <p className="gym-panel-desc">
                {data.activeSession.exercises.length} hareket · {activeStats.completedSets}/
                {activeStats.totalSets} set · {formatVolume(activeStats.totalVolume, unit)}
              </p>
            </div>
            <Button
              variant="primary"
              size="md"
              leftIcon={<Play size={14} />}
              onClick={() => ctx.navigate("workout")}
            >
              Antrenmana Devam Et
            </Button>
          </div>
          <div className="gym-dash-ex-grid">
            {data.activeSession.exercises.map((wex, idx) => {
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
        </section>
      ) : (
        <section className="gym-panel">
          <div className="gym-panel-head gym-panel-head-compact">
            <h2 className="gym-panel-title">Hızlı Başlat</h2>
            <Button
              variant="secondary"
              size="sm"
              rightIcon={<ArrowRight size={13} />}
              onClick={() => ctx.navigate("routines")}
            >
              Tüm Programlar
            </Button>
          </div>
          <div className="gym-dash-quick-grid">
            {data.routines.slice(0, 4).map((rtn) => (
              <div key={rtn.id} className="gym-dash-quick-item">
                <div className="gym-dash-quick-info">
                  <span className="gym-dash-quick-name">{rtn.name}</span>
                  <span className="gym-dash-quick-meta">
                    {rtn.exercises.length} hareket ·{" "}
                    <Clock size={11} style={{ verticalAlign: "-1px" }} /> ~
                    {estimateRoutineDurationMin(rtn.exercises)} dk
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Play size={12} />}
                  onClick={() => void handleQuickStart(rtn)}
                >
                  Başlat
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Recent Workouts */}
      {data.workouts.length > 0 && (
        <section className="gym-panel">
          <div className="gym-panel-head gym-panel-head-compact">
            <h2 className="gym-panel-title">Son Antrenmanlar</h2>
            <Button
              variant="secondary"
              size="sm"
              rightIcon={<ArrowRight size={13} />}
              onClick={() => ctx.navigate("history")}
            >
              Geçmiş
            </Button>
          </div>
          <div className="gym-recent-list">
            {data.workouts.slice(0, 3).map((w) => (
              <button
                key={w.id}
                type="button"
                className="gym-recent-row"
                onClick={() => ctx.navigate("history")}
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
