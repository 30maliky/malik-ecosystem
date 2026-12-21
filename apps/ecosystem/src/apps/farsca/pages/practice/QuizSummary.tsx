import { Badge, Button, Tooltip } from "@malik/ui";
import { FarscaPanel } from "../../FarscaPanel";
import { farscaActions } from "../../store";
import { SpeakerIcon } from "../../icons";
import { ScoreRing } from "./ScoreRing";
import { percentOf, quizSummaryMetrics } from "./logic";
import { formatDuration, MODE_LABELS, type ActiveQuiz } from "./types";

export interface QuizSummaryProps {
  quiz: ActiveQuiz;
  onBackToLobby: () => void;
  onRetry: () => void;
}

/** Test bittiğinde (veya erken sonlandırıldığında) gösterilen özet ekranı. */
export function QuizSummary({ quiz, onBackToLobby, onRetry }: QuizSummaryProps) {
  const { totalQ, answeredCount, wrongCount, skippedCount, scorePct, sortedResults } =
    quizSummaryMetrics(quiz);
  const elapsed = formatDuration((quiz.endedAt ?? Date.now()) - quiz.startedAt);

  return (
    <div className="fa-study-wrap">
      <section className="fa-dash-hero" aria-label="Test özeti">
        <div className="fa-dash-hero-left">
          <ScoreRing
            pct={scorePct}
            hasData={answeredCount > 0}
            ariaLabel={`Test doğruluğu %${scorePct}`}
          />
          <div className="fa-dash-hero-copy">
            <h1 className="fa-dash-title">
              {quiz.endedEarly ? "Test Sonlandırıldı" : `${MODE_LABELS[quiz.mode]} Tamamlandı`}
            </h1>
            <p className="fa-dash-sub">
              {MODE_LABELS[quiz.mode]} · {answeredCount} / {totalQ} soru · {elapsed}
            </p>
          </div>
        </div>

        <div className="fa-dash-hero-right">
          <div className="fa-dash-capsule">
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Doğru</span>
              <span className="fa-dash-cap-val is-ok">{quiz.score}</span>
            </div>
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Yanlış</span>
              <span className="fa-dash-cap-val">{wrongCount}</span>
            </div>
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Süre</span>
              <span className="fa-dash-cap-val">{elapsed}</span>
            </div>
          </div>

          <div className="fa-actions">
            <Button variant="secondary" size="md" onClick={onBackToLobby}>
              Alıştırmalara Dön
            </Button>
            <Button variant="primary" size="md" onClick={onRetry}>
              Tekrar Çöz
            </Button>
          </div>
        </div>
      </section>

      <FarscaPanel
        title="Test Sonuç Dağılımı"
        description={
          answeredCount > 0
            ? `${totalQ} sorudan ${answeredCount} tanesini cevapladın`
            : "Henüz bir soruyu cevaplamadın"
        }
        noPadding
      >
        <div className="fa-mem-rail" aria-hidden="true">
          <div
            className="fa-mem-seg-mastered"
            style={{ width: `${totalQ ? (quiz.score / totalQ) * 100 : 0}%` }}
          />
          <div
            className="fa-mem-seg-danger"
            style={{ width: `${totalQ ? (wrongCount / totalQ) * 100 : 0}%` }}
          />
        </div>

        <div className="fa-summary-strip is-3">
          <div className="fa-summary-cell">
            <div className="fa-summary-cell-head">
              <span className="fa-summary-cell-lbl">
                <span className="fa-dot is-ok" />
                Doğru
              </span>
              <span className="fa-summary-cell-pct">%{percentOf(quiz.score, totalQ)}</span>
            </div>
            <div className="fa-summary-cell-val fa-c-ok">{quiz.score}</div>
          </div>
          <div className="fa-summary-cell">
            <div className="fa-summary-cell-head">
              <span className="fa-summary-cell-lbl">
                <span className="fa-dot is-danger" />
                Yanlış
              </span>
              <span className="fa-summary-cell-pct">%{percentOf(wrongCount, totalQ)}</span>
            </div>
            <div className="fa-summary-cell-val fa-c-danger">{wrongCount}</div>
          </div>
          <div className="fa-summary-cell">
            <div className="fa-summary-cell-head">
              <span className="fa-summary-cell-lbl">
                <span className="fa-dot is-muted" />
                Kalan
              </span>
              <span className="fa-summary-cell-pct">%{percentOf(skippedCount, totalQ)}</span>
            </div>
            <div className="fa-summary-cell-val">{skippedCount}</div>
          </div>
        </div>
      </FarscaPanel>

      {sortedResults.length > 0 && (
        <FarscaPanel
          title={`Soru Dökümü (${sortedResults.length})`}
          description="Yanlış cevapladığın sorular üstte yer alır"
          noPadding
        >
          <div className="fa-summary-list">
            {sortedResults.map((res, idx) => (
              <div key={`${res.fa}-${idx}`} className="fa-summary-row">
                <div className="fa-summary-row-left">
                  <Badge variant={res.isCorrect ? "success" : "danger"} dot>
                    {res.isCorrect ? "Doğru" : "Yanlış"}
                  </Badge>
                  <div className="fa-summary-row-copy">
                    <div className="fa-summary-row-fa">
                      <span className="fa-text fa-sz-md" lang="fa">
                        {res.fa}
                      </span>
                      {res.translit && <span className="fa-translit">{res.translit}</span>}
                    </div>
                    <span className="fa-note">{res.tr}</span>
                  </div>
                </div>
                <div className="fa-actions">
                  <Tooltip content="Dinle" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      onClick={() => farscaActions.speak(res.speakText)}
                      aria-label="Dinle"
                    >
                      <SpeakerIcon size={15} />
                    </Button>
                  </Tooltip>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => farscaActions.speak(res.speakText, 0.72)}
                  >
                    0.75x
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </FarscaPanel>
      )}
    </div>
  );
}
