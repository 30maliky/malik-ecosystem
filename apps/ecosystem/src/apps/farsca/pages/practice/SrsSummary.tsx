import { Badge, Button, Tooltip } from "@malik/ui";
import { FarscaPanel } from "../../FarscaPanel";
import { farscaActions } from "../../store";
import { SpeakerIcon } from "../../icons";
import { ScoreRing } from "./ScoreRing";
import {
  sessionSummaryMetrics,
  sortReviewLog,
  type Quality,
  type ReviewLogEntry,
  type SessionStats
} from "./logic";
import { formatDuration } from "./types";

const QUALITY_META: Record<
  Quality,
  { label: string; variant: "danger" | "warning" | "accent" | "success" }
> = {
  1: { label: "Tekrar", variant: "danger" },
  2: { label: "Zor", variant: "warning" },
  3: { label: "İyi", variant: "accent" },
  4: { label: "Kolay", variant: "success" }
};

const STRIP_ITEMS = [
  { q: 1 as const, label: "Tekrar", dot: "is-danger", valCls: "fa-c-danger" },
  { q: 2 as const, label: "Zor", dot: "is-warn", valCls: "fa-c-warn" },
  { q: 3 as const, label: "İyi", dot: "is-accent", valCls: "fa-c-accent" },
  { q: 4 as const, label: "Kolay", dot: "is-ok", valCls: "fa-c-ok" }
];

export interface SrsSummaryProps {
  deckTitle: string;
  stats: SessionStats;
  reviewedLog: ReviewLogEntry[];
  queueLength: number;
  srsIdx: number;
  startedAt: number;
  endedAt: number | null;
  endedEarly: boolean;
  onBackToLobby: () => void;
  onResume: () => void;
  onRestart: () => void;
}

/** SRS oturumu bittiğinde / erken sonlandırıldığında gösterilen özet ekranı. */
export function SrsSummary({
  deckTitle,
  stats,
  reviewedLog,
  queueLength,
  srsIdx,
  startedAt,
  endedAt,
  endedEarly,
  onBackToLobby,
  onResume,
  onRestart
}: SrsSummaryProps) {
  const total = queueLength;
  const done = Math.min(srsIdx, total);
  const { totalRated, correctRated, accuracy } = sessionSummaryMetrics(stats);
  const elapsed = formatDuration((endedAt ?? Date.now()) - startedAt);
  const hasRemaining = endedEarly && srsIdx < queueLength;
  const sortedLog = sortReviewLog(reviewedLog);

  return (
    <>
      <section className="fa-dash-hero" aria-label="Oturum özeti">
        <div className="fa-dash-hero-left">
          <ScoreRing
            pct={accuracy}
            hasData={totalRated > 0}
            ariaLabel={`Oturum doğruluğu %${accuracy}`}
          />
          <div className="fa-dash-hero-copy">
            <h1 className="fa-dash-title">
              {hasRemaining ? "Oturum Sonlandırıldı" : "Oturum Tamamlandı"}
            </h1>
            <p className="fa-dash-sub">
              {deckTitle} · {done} / {total} kart · {elapsed}
            </p>
          </div>
        </div>

        <div className="fa-dash-hero-right">
          <div className="fa-dash-capsule">
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Doğru</span>
              <span className="fa-dash-cap-val is-ok">{correctRated}</span>
            </div>
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Tekrar</span>
              <span className="fa-dash-cap-val is-accent">{totalRated}</span>
            </div>
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Süre</span>
              <span className="fa-dash-cap-val">{elapsed}</span>
            </div>
          </div>

          <div className="fa-actions">
            <Button variant="secondary" size="md" onClick={onBackToLobby}>
              Destelere Dön
            </Button>
            {hasRemaining ? (
              <Button variant="primary" size="md" onClick={onResume}>
                Devam Et ({queueLength - srsIdx})
              </Button>
            ) : (
              <Button variant="primary" size="md" onClick={onRestart}>
                Tekrar Çalış
              </Button>
            )}
          </div>
        </div>
      </section>

      <FarscaPanel
        title="SM-2 Değerlendirme Dağılımı"
        description={
          totalRated > 0
            ? `Bu oturumda ${totalRated} kart değerlendirdin`
            : "Bu oturumda henüz kart değerlendirmedin"
        }
        noPadding
      >
        <div className="fa-mem-rail" aria-hidden="true">
          <div
            className="fa-mem-seg-mastered"
            style={{ width: `${totalRated ? (stats[4] / totalRated) * 100 : 0}%` }}
          />
          <div
            className="fa-mem-seg-consolidating"
            style={{ width: `${totalRated ? (stats[3] / totalRated) * 100 : 0}%` }}
          />
          <div
            className="fa-mem-seg-learning"
            style={{ width: `${totalRated ? (stats[2] / totalRated) * 100 : 0}%` }}
          />
          <div
            className="fa-mem-seg-danger"
            style={{ width: `${totalRated ? (stats[1] / totalRated) * 100 : 0}%` }}
          />
        </div>

        <div className="fa-summary-strip">
          {STRIP_ITEMS.map((item) => {
            const count = stats[item.q];
            const share = totalRated > 0 ? Math.round((count / totalRated) * 100) : 0;
            return (
              <div key={item.q} className="fa-summary-cell">
                <div className="fa-summary-cell-head">
                  <span className="fa-summary-cell-lbl">
                    <span className={`fa-dot ${item.dot}`} />
                    {item.label}
                  </span>
                  <span className="fa-summary-cell-pct">%{share}</span>
                </div>
                <div className={`fa-summary-cell-val ${item.valCls}`}>{count}</div>
              </div>
            );
          })}
        </div>
      </FarscaPanel>

      {sortedLog.length > 0 && (
        <FarscaPanel
          title={`Çalışılan Kartlar (${sortedLog.length})`}
          description="En çok zorlandığın kartlar üstte sıralanır"
          noPadding
        >
          <div className="fa-summary-list">
            {sortedLog.map((entry, idx) => {
              const meta = QUALITY_META[entry.quality];
              return (
                <div key={`${entry.card.cardId}-${idx}`} className="fa-summary-row">
                  <div className="fa-summary-row-left">
                    <Badge variant={meta.variant} dot>
                      {meta.label}
                    </Badge>
                    <div className="fa-summary-row-copy">
                      <div className="fa-summary-row-fa">
                        <span className="fa-text fa-sz-md" lang="fa">
                          {entry.card.front}
                        </span>
                        <span className="fa-translit">{entry.card.translit}</span>
                      </div>
                      <span className="fa-note">{entry.card.meaning}</span>
                    </div>
                  </div>
                  <div className="fa-actions">
                    <Tooltip content="Dinle" placement="top">
                      <Button
                        variant="secondary"
                        size="sm"
                        iconOnly
                        onClick={() => farscaActions.speak(entry.card.speakText || entry.card.front)}
                        aria-label="Dinle"
                      >
                        <SpeakerIcon size={15} />
                      </Button>
                    </Tooltip>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        farscaActions.speak(entry.card.speakText || entry.card.front, 0.72)
                      }
                    >
                      0.75x
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </FarscaPanel>
      )}
    </>
  );
}
