import { Check, Flame, Sparkles, Timer, VideoOff } from "lucide-react";
import { Button, Input, Modal, Textarea } from "@malik/ui";
import { getExerciseStillUrl, getExerciseVideoUrl } from "../../catalogue";
import {
  labelBodyPart,
  labelCategory,
  labelEquipment,
  labelTarget,
  type GymExerciseRaw
} from "../../types";
import { formatDurationClock, formatVolume } from "../../workoutStats";
import { capitalizeFirst } from "./helpers";

const REST_RING_RADIUS = 74;
const REST_RING_CIRCUMFERENCE = 2 * Math.PI * REST_RING_RADIUS;

export interface RestTimerModalProps {
  open: boolean;
  restRemainingSec: number;
  restPct: number;
  focusedEx: GymExerciseRaw | undefined;
  nextUndoneSetIdx: number;
  onAdjust: (deltaSec: number) => void;
  onSkip: () => void;
}

/** Set tamamlandığında otomatik açılan halka dinlenme sayacı modalı. */
export function RestTimerModal({
  open,
  restRemainingSec,
  restPct,
  focusedEx,
  nextUndoneSetIdx,
  onAdjust,
  onSkip
}: RestTimerModalProps) {
  const restRingOffset = REST_RING_CIRCUMFERENCE * (1 - restPct / 100);

  return (
    <Modal
      open={open}
      onClose={onSkip}
      title="Dinlenme"
      icon={<Timer size={16} />}
      maxWidth={380}
      footer={
        <div className="gym-rest-modal-footer">
          <div className="gym-rest-modal-adj">
            <Button variant="secondary" size="sm" onClick={() => onAdjust(-15)}>
              -15 sn
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onAdjust(15)}>
              +15 sn
            </Button>
          </div>
          <Button variant="primary" size="sm" onClick={onSkip}>
            Atla
          </Button>
        </div>
      }
    >
      <div className="gym-rest-modal-body">
        <div className="gym-rest-ring-wrap" role="status" aria-live="polite">
          <svg viewBox="0 0 180 180" className="gym-rest-ring-svg" aria-hidden="true">
            <circle
              cx="90"
              cy="90"
              r={REST_RING_RADIUS}
              fill="none"
              stroke="var(--border)"
              strokeWidth="7"
            />
            <circle
              cx="90"
              cy="90"
              r={REST_RING_RADIUS}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={REST_RING_CIRCUMFERENCE}
              strokeDashoffset={restRingOffset}
              transform="rotate(-90 90 90)"
              className="gym-rest-ring-fill"
            />
          </svg>
          <div className="gym-rest-ring-center">
            <span className="gym-rest-ring-time">{formatDurationClock(restRemainingSec)}</span>
            <span className="gym-rest-ring-sub">kalan süre</span>
          </div>
        </div>

        {focusedEx && (
          <div className="gym-rest-next-hint">
            <span className="gym-rest-next-lbl">
              {nextUndoneSetIdx >= 0
                ? `Sıradaki · Set ${nextUndoneSetIdx + 1}`
                : "Sonraki harekete hazırlan"}
            </span>
            <strong className="gym-rest-next-name">{capitalizeFirst(focusedEx.n)}</strong>
          </div>
        )}
      </div>
    </Modal>
  );
}

export interface FinishWorkoutModalProps {
  open: boolean;
  elapsedSec: number;
  stats: { completedSets: number; totalSets: number; totalVolume: number; prCount: number };
  unit: "kg" | "lb";
  finishName: string;
  finishNote: string;
  onChangeName: (v: string) => void;
  onChangeNote: (v: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

/** Antrenman bitirme özeti ve kaydetme modalı. */
export function FinishWorkoutModal({
  open,
  elapsedSec,
  stats,
  unit,
  finishName,
  finishNote,
  onChangeName,
  onChangeNote,
  onClose,
  onConfirm
}: FinishWorkoutModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Antrenmanı Tamamla"
      maxWidth={480}
      footer={
        <div className="gym-modal-footer">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Antrenmana Dön
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Check size={14} />}
            onClick={onConfirm}
          >
            Kaydet ve Bitir
          </Button>
        </div>
      }
    >
      <div className="gym-ex-detail">
        <div className="gym-ex-meta-grid">
          <div className="gym-ex-meta-cell">
            <span className="gym-ex-meta-lbl">Süre</span>
            <span className="gym-ex-meta-val is-accent">{formatDurationClock(elapsedSec)}</span>
          </div>
          <div className="gym-ex-meta-cell">
            <span className="gym-ex-meta-lbl">Tamamlanan Set</span>
            <span className="gym-ex-meta-val">
              {stats.completedSets} / {stats.totalSets}
            </span>
          </div>
          <div className="gym-ex-meta-cell">
            <span className="gym-ex-meta-lbl">Toplam Hacim</span>
            <span className="gym-ex-meta-val">{formatVolume(stats.totalVolume, unit)}</span>
          </div>
          <div className="gym-ex-meta-cell">
            <span className="gym-ex-meta-lbl">Yeni Rekor (PR)</span>
            <span className="gym-ex-meta-val">
              {stats.prCount > 0 ? (
                <span className="gym-pr-inline">
                  <Flame size={13} /> {stats.prCount} PR
                </span>
              ) : (
                "0"
              )}
            </span>
          </div>
        </div>

        {stats.completedSets === 0 && (
          <div className="gym-finish-hint">
            <Sparkles size={14} />
            <span>
              Henüz işaretlenmiş set yok. İstersen dönüp setleri ✓ ile işaretleyebilirsin.
            </span>
          </div>
        )}

        <label className="gym-field">
          <span className="gym-field-lbl">Antrenman Adı</span>
          <Input
            value={finishName}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder="Örn: Push — İtiş Günü"
          />
        </label>

        <label className="gym-field">
          <span className="gym-field-lbl">Antrenman Notu (Opsiyonel)</span>
          <Textarea
            rows={3}
            value={finishNote}
            onChange={(e) => onChangeNote(e.target.value)}
            placeholder="Enerji durumu, form notları veya bir sonraki seans hedefi..."
          />
        </label>
      </div>
    </Modal>
  );
}

export interface ExercisePreviewModalProps {
  exercise: GymExerciseRaw | null;
  mediaBaseUrl: string;
  videoFailed: boolean;
  onVideoError: () => void;
  onClose: () => void;
}

/** Egzersiz video ve yapılış adımları önizleme modalı. */
export function ExercisePreviewModal({
  exercise,
  mediaBaseUrl,
  videoFailed,
  onVideoError,
  onClose
}: ExercisePreviewModalProps) {
  const previewVideoUrl = exercise ? getExerciseVideoUrl(exercise.id, mediaBaseUrl) : null;
  const previewStillUrl = exercise ? getExerciseStillUrl(exercise.id, mediaBaseUrl) : null;

  return (
    <Modal
      open={Boolean(exercise)}
      onClose={onClose}
      title={exercise ? capitalizeFirst(exercise.n) : ""}
      maxWidth={520}
      footer={
        <div className="gym-modal-footer">
          <span />
          <Button variant="secondary" size="sm" onClick={onClose}>
            Kapat
          </Button>
        </div>
      }
    >
      {exercise && (
        <div className="gym-ex-detail">
          {previewVideoUrl && !videoFailed ? (
            <div className="gym-modal-video-stage">
              <video
                key={exercise.id}
                src={previewVideoUrl}
                poster={previewStillUrl ?? undefined}
                preload="auto"
                autoPlay
                loop
                muted
                playsInline
                disablePictureInPicture
                className="gym-modal-video"
                onError={onVideoError}
              />
            </div>
          ) : (
            <div className="gym-modal-video-empty">
              <VideoOff size={22} strokeWidth={1.6} />
              <span>
                {exercise.custom
                  ? "Özel egzersiz için video kaydı yok."
                  : "Video önizlemesi Masaüstü uygulamasında yerel diskten anlık oynatılır."}
              </span>
            </div>
          )}

          <div className="gym-ex-meta-grid">
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Hedef Kas</span>
              <span className="gym-ex-meta-val is-accent">{labelTarget(exercise.tg)}</span>
            </div>
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Bölge</span>
              <span className="gym-ex-meta-val">{labelBodyPart(exercise.bp)}</span>
            </div>
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Ekipman</span>
              <span className="gym-ex-meta-val">{labelEquipment(exercise.eq)}</span>
            </div>
            <div className="gym-ex-meta-cell">
              <span className="gym-ex-meta-lbl">Kategori</span>
              <span className="gym-ex-meta-val">{labelCategory(exercise.cat)}</span>
            </div>
          </div>

          {exercise.ins && exercise.ins.length > 0 && (
            <div className="gym-ex-steps-wrap">
              <span className="gym-ex-section-lbl">YAPILIŞ ADIMLARI</span>
              <ol className="gym-ex-steps">
                {exercise.ins.map((step, i) => (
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
  );
}
