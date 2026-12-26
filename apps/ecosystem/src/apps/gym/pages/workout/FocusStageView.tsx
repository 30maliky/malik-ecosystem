import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Link2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Trash2
} from "lucide-react";
import { Badge, Button, DropdownMenu, Tooltip } from "@malik/ui";
import { getExerciseStillUrl, getExerciseVideoUrl } from "../../catalogue";
import {
  labelEquipment,
  labelTarget,
  type GymActiveSession,
  type GymExerciseRaw,
  type GymSetLog,
  type GymWorkoutExerciseLog
} from "../../types";
import { formatDurationClock, formatVolume, type ExerciseHistoryBest } from "../../workoutStats";
import { ExerciseSetTable } from "./ExerciseSetTable";
import { capitalizeFirst } from "./helpers";

export interface FocusStageViewProps {
  session: GymActiveSession;
  focusIdx: number;
  focusedWex: GymWorkoutExerciseLog;
  focusedEx: GymExerciseRaw | undefined;
  focusedPrevBest: ExerciseHistoryBest | undefined;
  unit: "kg" | "lb";
  mediaBaseUrl: string;
  bestMap: Map<string, ExerciseHistoryBest>;
  elapsedSec: number;
  stats: { completedSets: number; totalSets: number; totalVolume: number; prCount: number };
  onChangeFocusIdx: (next: number) => void;
  onOpenAddExercise: () => void;
  onOpenPreview: (exerciseId: string) => void;
  onOpenSwap: (wex: GymWorkoutExerciseLog) => void;
  onToggleSuperset: (index: number) => void;
  onRemoveExercise: (wexId: string, label: string) => void;
  onUpdateSet: (
    wexId: string,
    setId: string,
    patch: Partial<GymSetLog>,
    triggerRestSec?: number
  ) => void;
  onAddSet: (wexId: string) => void;
  onRemoveLastSet: (wexId: string) => void;
  onCancelWorkout: () => void;
  onOpenFinish: () => void;
}

/** Aktif antrenman odak sahnesi: stepper, video, hareket kartı, set tablosu ve alt özet çubuğu. */
export function FocusStageView({
  session,
  focusIdx,
  focusedWex,
  focusedEx,
  focusedPrevBest,
  unit,
  mediaBaseUrl,
  bestMap,
  elapsedSec,
  stats,
  onChangeFocusIdx,
  onOpenAddExercise,
  onOpenPreview,
  onOpenSwap,
  onToggleSuperset,
  onRemoveExercise,
  onUpdateSet,
  onAddSet,
  onRemoveLastSet,
  onCancelWorkout,
  onOpenFinish
}: FocusStageViewProps) {
  const [videoExpanded, setVideoExpanded] = useState(true);
  const [videoPaused, setVideoPaused] = useState(false);
  const [focusVideoFailed, setFocusVideoFailed] = useState(false);
  const focusVideoRef = useRef<HTMLVideoElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setFocusVideoFailed(false);
    setVideoPaused(false);
  }, [focusIdx, focusedWex.exerciseId]);

  const focusedVideoUrl = focusedEx ? getExerciseVideoUrl(focusedEx.id, mediaBaseUrl) : null;
  const focusedStillUrl = focusedEx ? getExerciseStillUrl(focusedEx.id, mediaBaseUrl) : null;

  function toggleFocusVideoPlayback() {
    const vid = focusVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setVideoPaused(false);
    } else {
      vid.pause();
      setVideoPaused(true);
    }
  }

  function handleStageTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  }

  function handleStageTouchEnd(e: React.TouchEvent) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0 && focusIdx < session.exercises.length - 1) {
      onChangeFocusIdx(focusIdx + 1);
    } else if (dx > 0 && focusIdx > 0) {
      onChangeFocusIdx(focusIdx - 1);
    }
  }

  return (
    <div
      className="gym-focus-stage-wrap"
      onTouchStart={handleStageTouchStart}
      onTouchEnd={handleStageTouchEnd}
    >
      {/* PC Left Side Arrow */}
      <button
        type="button"
        className="gym-stage-arrow is-left"
        disabled={focusIdx <= 0}
        onClick={() => onChangeFocusIdx(Math.max(0, focusIdx - 1))}
        aria-label="Önceki hareket"
      >
        <ChevronLeft size={20} />
      </button>

      {/* Center Focus Column */}
      <div className="gym-focus-shell">
        {/* Minimal Numbered Stepper Pills */}
        <div className="gym-focus-stepper is-centered">
          <div className="gym-focus-pills">
            {session.exercises.map((wex, idx) => {
              const allDone = wex.sets.length > 0 && wex.sets.every((s) => s.done);
              const someDone = wex.sets.some((s) => s.done);
              const isActive = idx === focusIdx;
              return (
                <button
                  key={wex.id}
                  type="button"
                  className={`gym-focus-pill ${isActive ? "is-active" : ""} ${
                    allDone ? "is-complete" : someDone ? "is-partial" : ""
                  }`}
                  onClick={() => onChangeFocusIdx(idx)}
                >
                  <span>{idx + 1}</span>
                  {wex.supersetGroup && (
                    <em className="gym-focus-ss-dot">{wex.supersetGroup}</em>
                  )}
                </button>
              );
            })}
            <Tooltip content="Yeni hareket ekle" placement="top">
              <button
                type="button"
                className="gym-focus-pill is-add"
                onClick={onOpenAddExercise}
                aria-label="Hareket ekle"
              >
                <Plus size={13} />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Spacious Video Stage */}
        {focusedVideoUrl && !focusVideoFailed && videoExpanded && (
          <div className="gym-focus-video-stage">
            <video
              ref={focusVideoRef}
              key={focusedVideoUrl}
              src={focusedVideoUrl}
              poster={focusedStillUrl ?? undefined}
              preload="auto"
              autoPlay
              loop
              muted
              playsInline
              disablePictureInPicture
              className="gym-focus-video"
              onClick={toggleFocusVideoPlayback}
              onError={() => setFocusVideoFailed(true)}
            />
            <button
              type="button"
              className="gym-focus-video-chip is-left"
              onClick={() => setVideoExpanded(false)}
            >
              <EyeOff size={12} /> Küçült
            </button>
            <button
              type="button"
              className="gym-focus-video-chip is-right"
              onClick={toggleFocusVideoPlayback}
            >
              {videoPaused ? <Play size={12} /> : <Pause size={12} />}
              {videoPaused ? "Oynat" : "Duraklat"}
            </button>
          </div>
        )}

        {/* Focused Exercise Card */}
        <section className="gym-workout-ex-card">
          <div className="gym-workout-ex-head gym-focus-ex-head">
            <button
              type="button"
              className="gym-workout-ex-title-btn"
              onClick={() => onOpenPreview(focusedWex.exerciseId)}
            >
              <div className="gym-workout-ex-copy">
                <div className="gym-routine-card-title-wrap">
                  <span className="gym-focus-ex-title">
                    {focusedEx ? capitalizeFirst(focusedEx.n) : focusedWex.exerciseId}
                  </span>
                  {focusedWex.supersetGroup && (
                    <Badge variant="accent">Süperset {focusedWex.supersetGroup}</Badge>
                  )}
                </div>
                <span className="gym-workout-ex-sub">
                  {focusedEx
                    ? `${labelTarget(focusedEx.tg)} · ${labelEquipment(focusedEx.eq)}`
                    : "Egzersiz"}
                  {focusedPrevBest
                    ? ` · Önceki en iyi: ${focusedPrevBest.bestWeight} ${unit} × ${focusedPrevBest.bestReps}`
                    : ""}
                </span>
              </div>
            </button>

            <div className="gym-workout-ex-actions">
              {focusedVideoUrl && !focusVideoFailed && !videoExpanded && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Eye size={13} />}
                  onClick={() => setVideoExpanded(true)}
                >
                  Video
                </Button>
              )}
              <DropdownMenu
                align="right"
                backdrop
                minWidth={210}
                trigger={(open) => (
                  <Button
                    variant={open ? "soft" : "secondary"}
                    size="sm"
                    iconOnly
                    aria-label="Hareket seçenekleri"
                  >
                    <MoreHorizontal size={15} />
                  </Button>
                )}
                sections={[
                  {
                    id: "ex-actions",
                    items: [
                      {
                        id: "swap",
                        label: "Hareketi Değiştir",
                        icon: <ArrowLeftRight size={14} />,
                        onSelect: () => onOpenSwap(focusedWex)
                      },
                      {
                        id: "superset",
                        label: focusedWex.supersetGroup
                          ? "Süperseti Çöz"
                          : "Sonrakiyle Süperset",
                        icon: <Link2 size={14} />,
                        active: Boolean(focusedWex.supersetGroup),
                        onSelect: () => onToggleSuperset(focusIdx)
                      }
                    ]
                  },
                  {
                    id: "ex-danger",
                    items: [
                      {
                        id: "remove",
                        label: "Hareketi Kaldır",
                        icon: <Trash2 size={14} />,
                        danger: true,
                        onSelect: () =>
                          onRemoveExercise(
                            focusedWex.id,
                            focusedEx ? capitalizeFirst(focusedEx.n) : focusedWex.exerciseId
                          )
                      }
                    ]
                  }
                ]}
              />
            </div>
          </div>

          <ExerciseSetTable
            wex={focusedWex}
            unit={unit}
            bestMap={bestMap}
            onUpdateSet={onUpdateSet}
            onAddSet={onAddSet}
            onRemoveLastSet={onRemoveLastSet}
          />
        </section>

        {/* Frameless Minimal Bottom Bar */}
        <footer className="gym-live-bottom-bar">
          <div className="gym-live-bottom-stats">
            <span className="gym-live-inline-stat is-accent">
              {formatDurationClock(elapsedSec)}
            </span>
            <span className="gym-live-inline-sep" aria-hidden="true">
              ·
            </span>
            <span className="gym-live-inline-stat">
              <strong>
                {stats.completedSets}/{stats.totalSets}
              </strong>{" "}
              set
            </span>
            <span className="gym-live-inline-sep" aria-hidden="true">
              ·
            </span>
            <span className="gym-live-inline-stat">
              <strong>{formatVolume(stats.totalVolume, unit)}</strong>
            </span>
            {stats.prCount > 0 && (
              <>
                <span className="gym-live-inline-sep" aria-hidden="true">
                  ·
                </span>
                <span className="gym-live-inline-stat is-success">
                  <strong>{stats.prCount} PR</strong>
                </span>
              </>
            )}
          </div>

          <div className="gym-live-hud-actions">
            <Button variant="secondary" size="sm" onClick={onCancelWorkout}>
              İptal
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Flag size={13} />}
              onClick={onOpenFinish}
            >
              Bitir
            </Button>
          </div>
        </footer>
      </div>

      {/* PC Right Side Arrow */}
      <button
        type="button"
        className="gym-stage-arrow is-right"
        disabled={focusIdx >= session.exercises.length - 1}
        onClick={() => onChangeFocusIdx(Math.min(session.exercises.length - 1, focusIdx + 1))}
        aria-label="Sonraki hareket"
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
