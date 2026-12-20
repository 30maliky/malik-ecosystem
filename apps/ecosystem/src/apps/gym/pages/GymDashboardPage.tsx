import { useMemo } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Dumbbell,
  Play,
  Trophy
} from "lucide-react";
import { Badge, Button, Card, useToast } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import {
  createSessionFromRoutine,
  estimateRoutineDurationMin
} from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import {
  getTodayWeekdayKey,
  GYM_WEEKDAYS,
  type GymRoutine,
  type GymWeekdayKey
} from "../types";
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
  const todayKey = getTodayWeekdayKey();
  const bestMap = useMemo(() => buildExerciseBestMap(data.workouts), [data.workouts]);
  const routineById = useMemo(
    () => new Map(data.routines.map((r) => [r.id, r])),
    [data.routines]
  );

  const scheduledDays = useMemo(
    () =>
      GYM_WEEKDAYS.filter((d) =>
        (data.weeklyPlan[d.key] ?? []).some((rid) => routineById.has(rid))
      ),
    [data.weeklyPlan, routineById]
  );

  const hasWeeklyPlan = scheduledDays.length > 0;
  const weeklyGoal = hasWeeklyPlan
    ? scheduledDays.length
    : Math.max(1, Math.min(7, data.settings.weeklyGoal || 4));

  const todayRoutines = useMemo(
    () =>
      (data.weeklyPlan[todayKey] ?? [])
        .map((id) => routineById.get(id))
        .filter((r): r is GymRoutine => Boolean(r)),
    [data.weeklyPlan, todayKey, routineById]
  );
  const todayRoutine = todayRoutines[0] ?? null;

  // Next scheduled training day after today (for Rest Day card)
  const nextScheduled = useMemo(() => {
    if (!hasWeeklyPlan) return null;
    const todayIdx = GYM_WEEKDAYS.findIndex((d) => d.key === todayKey);
    for (let offset = 1; offset <= 7; offset++) {
      const wd = GYM_WEEKDAYS[(todayIdx + offset) % 7];
      if (!wd) continue;
      const firstRtn = (data.weeklyPlan[wd.key] ?? [])
        .map((id) => routineById.get(id))
        .find((r): r is GymRoutine => Boolean(r));
      if (firstRtn) return { dayLabel: wd.label, routine: firstRtn };
    }
    return null;
  }, [hasWeeklyPlan, todayKey, data.weeklyPlan, routineById]);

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
      const dayRoutines = (data.weeklyPlan[wd.key as GymWeekdayKey] ?? [])
        .map((id) => routineById.get(id))
        .filter((r): r is GymRoutine => Boolean(r));
      return {
        key: wd.key,
        short: wd.short,
        label: wd.label,
        trained: trainedDays.has(iso),
        isToday: iso === todayIso,
        routines: dayRoutines
      };
    });

    return { days, weekWorkouts, weekVolume };
  }, [data.workouts, data.weeklyPlan, routineById]);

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

  const heroTitle = data.activeSession
    ? `Devam ediyor: ${data.activeSession.name}`
    : todayRoutines.length > 1
      ? `Bugün: ${todayRoutines.length} Planlı Antrenman`
      : todayRoutine
        ? `Bugün: ${todayRoutine.name}`
        : hasWeeklyPlan
          ? "Bugün Dinlenme Günü"
          : `Bu hafta ${weekSummary.weekWorkouts} / ${weeklyGoal} antrenman`;

  const heroDesc =
    data.activeSession && activeStats
      ? `${activeStats.completedSets}/${activeStats.totalSets} set tamamlandı · ${formatVolume(activeStats.totalVolume, unit)}`
      : todayRoutines.length > 1
        ? todayRoutines.map((r) => r.name).join(" + ")
        : todayRoutine
          ? `${todayRoutine.exercises.length} hareket · ~${estimateRoutineDurationMin(todayRoutine.exercises)} dk · Başlamak için tıkla`
          : hasWeeklyPlan && nextScheduled
            ? `Sıradaki antrenman: ${nextScheduled.dayLabel} · ${nextScheduled.routine.name}`
            : `${data.workouts.length} toplam seans · ${data.routines.length} kayıtlı şablon`;

  return (
    <div className="gym-page">
      {/* 1. Clean Executive Summary Hero */}
      <Card
        variant="summary"
        progress={weeklyPct}
        progressLabel={`${weekSummary.weekWorkouts}/${weeklyGoal}`}
        title={heroTitle}
        description={heroDesc}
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
        onClick={() =>
          todayRoutines.length === 1 && todayRoutine && !data.activeSession
            ? void handleQuickStart(todayRoutine)
            : ctx.navigate("workout")
        }
        tooltip={
          data.activeSession
            ? "Devam eden antrenmana dön"
            : todayRoutines.length > 1
              ? "Bugünün planlı antrenmanlarını seçip başlat"
              : todayRoutine
                ? `"${todayRoutine.name}" antrenmanını hemen başlat`
                : "Canlı antrenman ekranına git"
        }
      />

      {/* 2. Full-Width 7-Day Weekly Plan Strip */}
      <section className="gym-panel">
        <div className="gym-panel-head gym-panel-head-compact">
          <div className="gym-routine-card-title-wrap">
            <h2 className="gym-panel-title">Haftalık Plan</h2>
            <span className="gym-routine-meta">
              {weekSummary.weekWorkouts}/{weeklyGoal} tamamlandı
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            rightIcon={<ArrowRight size={13} />}
            onClick={() => ctx.navigate("routines")}
          >
            Planı Düzenle
          </Button>
        </div>

        <div className="gym-week-plan-strip">
          {weekSummary.days.map((d) => (
            <button
              key={d.key}
              type="button"
              className={`gym-week-plan-cell ${d.isToday ? "is-today" : ""} ${
                d.trained ? "is-trained" : ""
              } ${d.routines.length > 0 ? "has-routine" : "is-rest"}`}
              onClick={() => ctx.navigate("routines")}
            >
              <div className="gym-week-plan-top">
                <span className="gym-week-plan-day">{d.short}</span>
                {d.trained ? (
                  <span className="gym-week-plan-check" aria-label="Tamamlandı">
                    <Check size={10} strokeWidth={3} />
                  </span>
                ) : (
                  <span className="gym-week-plan-dot" aria-hidden="true" />
                )}
              </div>
              <span className="gym-week-plan-name">
                {d.routines.length === 0
                  ? "Dinlenme"
                  : d.routines.length === 1
                    ? d.routines[0]?.name
                    : `${d.routines[0]?.name} +${d.routines.length - 1}`}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Single Focused Today Card (Zero Dead Height) */}
      <section className="gym-panel">
        {data.activeSession && activeStats ? (
          <>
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
          </>
        ) : todayRoutines.length > 1 ? (
          <>
            <div className="gym-panel-head gym-panel-head-compact">
              <div>
                <h2 className="gym-panel-title">Bugünün Planlı Antrenmanları</h2>
                <p className="gym-panel-desc">
                  Bugün için {todayRoutines.length} program planlandı — istediğinle başla.
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => ctx.navigate("workout")}>
                Tümü
              </Button>
            </div>
            <div className="gym-recent-list">
              {todayRoutines.map((rtn) => (
                <div key={rtn.id} className="gym-recent-row gym-today-multi-row">
                  <div className="gym-recent-left">
                    <div className="gym-recent-ico">
                      <Dumbbell size={14} strokeWidth={1.7} />
                    </div>
                    <div className="gym-recent-copy">
                      <span className="gym-recent-title">{rtn.name}</span>
                      <span className="gym-recent-sub">
                        {rtn.exercises.length} hareket · ~
                        {estimateRoutineDurationMin(rtn.exercises)} dk
                        {rtn.split ? ` · ${rtn.split}` : ""}
                      </span>
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Play size={12} />}
                    onClick={() => void handleQuickStart(rtn)}
                  >
                    Başlat
                  </Button>
                </div>
              ))}
            </div>
          </>
        ) : todayRoutine ? (
          <>
            <div className="gym-panel-head">
              <div>
                <div className="gym-routine-card-title-wrap">
                  <h2 className="gym-panel-title">{todayRoutine.name}</h2>
                  {todayRoutine.split && <Badge variant="neutral">{todayRoutine.split}</Badge>}
                </div>
                <p className="gym-panel-desc">
                  Bugünün planlı antrenmanı · {todayRoutine.exercises.length} hareket ·{" "}
                  <Clock size={11} style={{ verticalAlign: "-1px" }} /> ~
                  {estimateRoutineDurationMin(todayRoutine.exercises)} dk
                </p>
              </div>
              <div className="gym-tags-row">
                <Button variant="ghost" size="sm" onClick={() => ctx.navigate("workout")}>
                  Farklı Seç
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<Play size={14} />}
                  onClick={() => void handleQuickStart(todayRoutine)}
                >
                  Antrenmanı Başlat
                </Button>
              </div>
            </div>

            <div className="gym-dash-ex-grid">
              {todayRoutine.exercises.map((item, idx) => {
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
        ) : hasWeeklyPlan ? (
          <div className="gym-panel-body gym-rest-day-banner">
            <div className="gym-rest-day-left">
              <div className="gym-recent-ico">
                <Coffee size={16} strokeWidth={1.7} />
              </div>
              <div>
                <h2 className="gym-panel-title">Bugün Dinlenme Günü</h2>
                <p className="gym-panel-desc">
                  {nextScheduled
                    ? `Kaslar toparlanıyor · Sıradaki seans: ${nextScheduled.dayLabel} (${nextScheduled.routine.name})`
                    : "İyi dinlenmeler, toparlanma kas gelişiminin yarısıdır."}
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Play size={13} />}
              onClick={() => ctx.navigate("workout")}
            >
              Serbest Başlat
            </Button>
          </div>
        ) : (
          <div className="gym-panel-body gym-rest-day-banner">
            <div className="gym-rest-day-left">
              <div className="gym-recent-ico">
                <CalendarDays size={16} strokeWidth={1.7} />
              </div>
              <div>
                <h2 className="gym-panel-title">Haftalık Planını Oluştur</h2>
                <p className="gym-panel-desc">
                  Haftanın hangi günü ne çalışacağını belirle; her gün açtığında bugünkü seansın
                  hazır gelsin.
                </p>
              </div>
            </div>
            <div className="gym-tags-row">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<CalendarDays size={13} />}
                onClick={() => ctx.navigate("routines")}
              >
                Planı Kur
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Play size={13} />}
                onClick={() => ctx.navigate("workout")}
              >
                Hemen Başlat
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* 4. Recent Workouts (Only when logged workouts exist) */}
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
              İstatistikler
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
