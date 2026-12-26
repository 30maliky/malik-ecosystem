import { Badge, Button, Tooltip } from "@malik/ui";
import { FarscaPanel } from "../../FarscaPanel";
import { farscaActions, previewIntervalLabel } from "../../store";
import { SpeakerIcon } from "../../icons";
import type { SrsCardRecord } from "../../types";
import type { Quality } from "./logic";
import type { QueuedCard } from "./types";

export interface FlashcardProps {
  card: QueuedCard;
  existingRec: SrsCardRecord | undefined;
  revealed: boolean;
  onReveal: () => void;
  onRate: (quality: Quality) => void;
}

const RATE_LABELS: Record<Quality, string> = {
  1: "Tekrar",
  2: "Zor",
  3: "İyi",
  4: "Kolay"
};

function LetterChips({ letters }: { letters: string[] }) {
  return (
    <div className="fa-letter-chips">
      {letters.map((ch, idx) => (
        <span key={`${ch}-${idx}`} className="fa-text fa-letter-chip" lang="fa">
          {ch}
        </span>
      ))}
    </div>
  );
}

/** Sade, cevabı sızdırmayan ve odak bozmayan SM-2 çalışma kartı. */
export function Flashcard({
  card,
  existingRec,
  revealed,
  onReveal,
  onRate
}: FlashcardProps) {
  const cleanLabel = card.type === "letter" ? "Harf" : card.category || "Kelime";

  return (
    <>
      <FarscaPanel
        className="fa-flashcard"
        title={
          <div className="fa-row">
            <Badge variant="neutral">{cleanLabel}</Badge>
            {existingRec && existingRec.reps > 0 && (
              <span className="fa-note">
                {existingRec.reps} tekrar · {existingRec.intervalDays}g
              </span>
            )}
          </div>
        }
        action={
          <div className="fa-actions" onClick={(e) => e.stopPropagation()}>
            <Tooltip content="Telaffuzu dinle" shortcut={["R"]} placement="top">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => farscaActions.speak(card.speakText || card.front)}
                aria-label="Dinle"
              >
                <SpeakerIcon size={15} />
              </Button>
            </Tooltip>
          </div>
        }
        noPadding
      >
        <div
          className="fa-flashcard-stage"
          onClick={() => {
            if (!revealed) onReveal();
          }}
        >
          {card.askReverse ? (
            <>
              <div className="fa-wotd-title" style={{ fontSize: "1.75rem" }}>
                {card.meaning}
              </div>

              {!revealed ? (
                <p className="fa-note">Cevabı görmek için karta tıkla</p>
              ) : (
                <div className="fa-flashcard-reveal">
                  <div className="fa-text fa-sz-hero" lang="fa">
                    {card.front}
                  </div>
                  <div className="fa-translit">{card.translit}</div>
                  {card.altInfo && <div className="fa-diff">{card.altInfo}</div>}
                  {card.letters && <LetterChips letters={card.letters} />}
                  {card.note && <p className="fa-note">{card.note}</p>}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="fa-text fa-sz-hero" lang="fa">
                {card.front}
              </div>

              {!revealed ? (
                <p className="fa-note">Cevabı görmek için karta tıkla</p>
              ) : (
                <div className="fa-flashcard-reveal">
                  <div className="fa-translit">{card.translit}</div>
                  <div className="fa-wotd-title" style={{ fontSize: "1.3rem" }}>
                    {card.meaning}
                  </div>
                  {card.altInfo && <div className="fa-diff">{card.altInfo}</div>}
                  {card.letters && <LetterChips letters={card.letters} />}
                  {card.note && <p className="fa-note">{card.note}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </FarscaPanel>

      {revealed ? (
        <>
          <div className="fa-rate-strip">
            {([1, 2, 3, 4] as const).map((q) => (
              <button
                key={q}
                type="button"
                className={`fa-rate-seg is-r${q}`}
                onClick={() => onRate(q)}
              >
                <span className="fa-rate-label">
                  <kbd className="fa-keycap">{q}</kbd>
                  <span>{RATE_LABELS[q]}</span>
                </span>
                <span className="fa-rate-sub">{previewIntervalLabel(existingRec, q)}</span>
              </button>
            ))}
          </div>
          <div className="fa-kbd-dock" aria-hidden="true">
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">1–4</kbd> Değerlendir
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">R</kbd> Dinle
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Z</kbd> Geri Al
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Esc</kbd> Çık
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="fa-study-actions">
            <Tooltip content="Cevabı göster" shortcut={["Space"]} placement="top">
              <Button variant="primary" size="md" onClick={onReveal}>
                Cevabı Göster
              </Button>
            </Tooltip>
          </div>
          <div className="fa-kbd-dock" aria-hidden="true">
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Space</kbd> Çevir
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">R</kbd> Dinle
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Z</kbd> Geri Al
            </span>
            <span className="fa-kbd-item">
              <kbd className="fa-keycap">Esc</kbd> Çık
            </span>
          </div>
        </>
      )}
    </>
  );
}
