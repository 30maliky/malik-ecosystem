import { Button, Tooltip } from "@malik/ui";
import { FarscaPanel } from "../../FarscaPanel";
import { farscaActions } from "../../store";
import { SpeakerIcon } from "../../icons";
import { QuizBar } from "./QuizBar";
import { MODE_LABELS, type ActiveQuiz, type ChoiceQuestion } from "./types";

export interface ChoiceQuestionViewProps {
  quiz: ActiveQuiz;
  question: ChoiceQuestion;
  totalQ: number;
  pct: number;
  onExit: () => void;
  onPickOption: (optionId: string) => void;
  onNext: () => void;
}

/** Çoktan seçmeli ve dinleme (yazı gizli) soru ekranı. */
export function ChoiceQuestionView({
  quiz,
  question: q,
  totalQ,
  pct,
  onExit,
  onPickOption,
  onNext
}: ChoiceQuestionViewProps) {
  const isListeningHidden = q.mode === "listening" && !quiz.answeredId;

  return (
    <div className="fa-study-wrap">
      <QuizBar
        modeLabel={MODE_LABELS[quiz.mode]}
        score={quiz.score}
        index={quiz.index}
        totalQ={totalQ}
        pct={pct}
        onExit={onExit}
      />

      <FarscaPanel
        title={
          q.promptHint ||
          (isListeningHidden ? "Sesi dinle ve doğru anlamı seç" : "Doğru cevabı seç (1–4)")
        }
        action={
          <div className="fa-actions">
            <Tooltip content="Dinle (R)" placement="top">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => farscaActions.speak(q.speakText)}
                aria-label="Dinle"
              >
                <SpeakerIcon size={15} />
              </Button>
            </Tooltip>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => farscaActions.speak(q.speakText, 0.72)}
            >
              0.75x
            </Button>
          </div>
        }
      >
        <div className="fa-flashcard-stage" style={{ minHeight: 180 }}>
          {isListeningHidden ? (
            <>
              <Button
                variant="primary"
                size="lg"
                leftIcon={<SpeakerIcon size={18} />}
                onClick={() => farscaActions.speak(q.speakText)}
              >
                Sesi Dinle
              </Button>
              <p className="fa-note">
                Tekrar dinlemek için tıkla veya <span className="fa-kbd">R</span> tuşuna bas
              </p>
            </>
          ) : (
            <div className="fa-text fa-sz-hero" lang="fa">
              {q.promptFa}
            </div>
          )}
        </div>
      </FarscaPanel>

      <div className="fa-grid-2">
        {q.options.map((opt, idx) => {
          let cls = "fa-quiz-opt";
          if (quiz.answeredId) {
            if (opt.id === q.correctId) cls += " is-correct";
            else if (opt.id === quiz.answeredId) cls += " is-wrong";
            else cls += " is-dim";
          }
          return (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(quiz.answeredId)}
              className={cls}
              onClick={() => onPickOption(opt.id)}
            >
              <span className="fa-kbd">{idx + 1}</span>
              <span>
                {opt.isFa ? (
                  <span className="fa-text fa-sz-md" lang="fa">
                    {opt.label}
                  </span>
                ) : (
                  opt.label
                )}
              </span>
              <span />
            </button>
          );
        })}
      </div>

      {quiz.answeredId ? (
        <FarscaPanel>
          <div className="fa-row-between">
            <div>
              <div
                className={`fa-meaning ${quiz.answeredId === q.correctId ? "fa-c-ok" : "fa-c-danger"}`}
              >
                {quiz.answeredId === q.correctId
                  ? "Doğru!"
                  : "Yanlış — Zayıf Nokta Radarına eklendi"}
              </div>
              <p className="fa-note">{q.explanation}</p>
            </div>
            <Tooltip content="Sonraki soru" shortcut={["Enter"]} placement="top">
              <Button variant="primary" size="md" onClick={onNext}>
                {quiz.index + 1 === totalQ ? "Bitir" : "Sonraki"}
              </Button>
            </Tooltip>
          </div>
        </FarscaPanel>
      ) : (
        <div className="fa-kbd-dock" aria-hidden="true">
          <span className="fa-kbd-item">
            <kbd className="fa-keycap">1–{q.options.length}</kbd> Seç
          </span>
          <span className="fa-kbd-item">
            <kbd className="fa-keycap">R</kbd> Dinle
          </span>
          <span className="fa-kbd-item">
            <kbd className="fa-keycap">Esc</kbd> Çık
          </span>
        </div>
      )}
    </div>
  );
}
