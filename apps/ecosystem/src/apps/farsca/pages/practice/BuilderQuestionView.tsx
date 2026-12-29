import { Button, Tooltip } from "@malik/ui";
import { FarscaPanel } from "../../FarscaPanel";
import { farscaActions } from "../../store";
import { SpeakerIcon } from "../../icons";
import { QuizBar } from "./QuizBar";
import { MODE_LABELS, type ActiveQuiz, type BuilderQuestion, type BuilderTile } from "./types";

export interface BuilderQuestionViewProps {
  quiz: ActiveQuiz;
  question: BuilderQuestion;
  totalQ: number;
  pct: number;
  onExit: () => void;
  onRemoveTile: (index: number) => void;
  onPickTile: (tile: BuilderTile) => void;
  onClearTiles: () => void;
  onCheck: () => void;
  onNext: () => void;
}

/** Kelime / cümle inşa ve dikte soru ekranı. */
export function BuilderQuestionView({
  quiz,
  question: q,
  totalQ,
  pct,
  onExit,
  onRemoveTile,
  onPickTile,
  onClearTiles,
  onCheck,
  onNext
}: BuilderQuestionViewProps) {
  const pickedUids = new Set(q.picked.map((p) => p.uid));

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
          q.isDictation
            ? "Sesi dinle ve duyduğun kelimenin harflerini sağdan sola diz"
            : q.subType === "word"
              ? "Harfleri sağdan sola dizerek kelimeyi oluştur"
              : "Kelimeleri sağdan sola dizerek cümleyi oluştur"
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
        <div className="fa-flashcard-stage" style={{ minHeight: 230, padding: "18px 8px" }}>
          {q.isDictation && !q.checked ? (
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
                Duyduğun kelimenin harflerini diz · Tekrar dinle <span className="fa-kbd">R</span>
              </p>
            </>
          ) : (
            <>
              <div className="fa-wotd-title" style={{ fontSize: "1.4rem" }}>
                {q.promptTr}
              </div>
              <div className="fa-translit">{q.promptTranslit}</div>
            </>
          )}

          {q.picked.length > 0 && !q.checked && (
            <div
              className="fa-text fa-sz-lg"
              lang="fa"
              aria-live="polite"
              style={{
                padding: "4px 14px",
                borderRadius: "8px",
                border: "1px solid var(--border)",
                background: "var(--surface-elevated)",
                color: "var(--accent-text)",
                minHeight: "38px"
              }}
            >
              {q.picked.map((t) => t.text).join("")}
            </div>
          )}

          <div
            className={`fa-builder-slot${q.checked ? (q.isCorrect ? " is-correct" : " is-wrong") : ""}`}
          >
            {q.picked.length === 0 && (
              <span className="fa-note" dir="ltr">
                Aşağıdaki kartlara tıklayarak buraya diz (sağdan sola)
              </span>
            )}
            {q.picked.map((tile, idx) => (
              <button
                key={`${tile.uid}-${idx}`}
                type="button"
                disabled={q.checked}
                className="fa-text fa-tile-btn is-picked"
                lang="fa"
                onClick={() => onRemoveTile(idx)}
              >
                {tile.text}
              </button>
            ))}
          </div>

          <div className="fa-tile-bank">
            {q.bankTiles.map((tile) => {
              const used = pickedUids.has(tile.uid);
              return (
                <button
                  key={tile.uid}
                  type="button"
                  disabled={used || q.checked}
                  className="fa-text fa-tile-btn"
                  lang="fa"
                  onClick={() => onPickTile(tile)}
                >
                  {tile.text}
                </button>
              );
            })}
          </div>
        </div>
      </FarscaPanel>

      {!q.checked ? (
        <>
          <div className="fa-row" style={{ justifyContent: "center" }}>
            <Button variant="secondary" size="md" onClick={onClearTiles}>
              Temizle
            </Button>
            <Tooltip content="Dizilimi kontrol et" shortcut={["Enter"]} placement="top">
              <Button
                variant="primary"
                size="md"
                disabled={q.picked.length !== q.expectedTiles.length}
                onClick={onCheck}
              >
                Kontrol Et
              </Button>
            </Tooltip>
          </div>
          <div className="fa-kbd-dock" aria-hidden="true">
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Enter</kbd> Kontrol Et
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Backspace</kbd> Geri Sil
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">R</kbd> Dinle
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Esc</kbd> Çık
            </span>
          </div>
        </>
      ) : (
        <FarscaPanel>
          <div className="fa-row-between">
            <div>
              <div className={`fa-meaning ${q.isCorrect ? "fa-c-ok" : "fa-c-danger"}`}>
                {q.isCorrect ? "Doğru dizilim!" : "Doğru dizilim:"}
              </div>
              <div className="fa-text fa-sz-md" lang="fa">
                {q.targetText}
              </div>
            </div>
            <Tooltip content="Sonraki soru" shortcut={["Enter"]} placement="top">
              <Button variant="primary" size="md" onClick={onNext}>
                {quiz.index + 1 === totalQ ? "Bitir" : "Sonraki"}
              </Button>
            </Tooltip>
          </div>
        </FarscaPanel>
      )}
    </div>
  );
}
