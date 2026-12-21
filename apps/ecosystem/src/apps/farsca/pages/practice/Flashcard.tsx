import { Badge, Button, Tooltip } from "@malik/ui";
import { FarscaPanel } from "../../FarscaPanel";
import { farscaActions, previewIntervalLabel } from "../../store";
import { SpeakerIcon } from "../../icons";
import type { SrsCardRecord } from "../../types";
import type { Quality } from "./logic";
import type { QueuedCard } from "./types";

const RATE_LABELS: Record<Quality, string> = { 1: "Tekrar", 2: "Zor", 3: "İyi", 4: "Kolay" };

function LetterChips({ letters }: { letters: string[] }) {
  return (
    <div className="fa-letter-chips is-center">
      {letters.map((ch, i) => (
        <span key={`${ch}-${i}`} className="fa-text fa-letter-chip" lang="fa">
          {ch}
        </span>
      ))}
    </div>
  );
}

export interface FlashcardProps {
  card: QueuedCard;
  existingRec: SrsCardRecord | undefined;
  revealed: boolean;
  showHint: boolean;
  onReveal: () => void;
  onShowHint: () => void;
  onRate: (quality: Quality) => void;
}

/** Tek bir SRS kartı: ön/arka yüz, değerlendirme şeridi ve kısayol ipuçları. */
export function Flashcard({
  card,
  existingRec,
  revealed,
  showHint,
  onReveal,
  onShowHint,
  onRate
}: FlashcardProps) {
  return (
    <>
      <FarscaPanel
        className="fa-flashcard"
        title={
          <div className="fa-row">
            <Badge variant="accent">
              Ders {card.lessonId.replace("ders-", "")} · {card.category}
            </Badge>
            {existingRec && existingRec.reps > 0 && (
              <Badge variant="neutral">
                {existingRec.reps} tekrar · {existingRec.intervalDays}g
              </Badge>
            )}
          </div>
        }
        action={
          <div className="fa-actions" onClick={(e) => e.stopPropagation()}>
            <Tooltip content="Dinle (R)" placement="top">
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
            <Button
              variant="secondary"
              size="sm"
              onClick={() => farscaActions.speak(card.speakText || card.front, 0.72)}
            >
              0.75x
            </Button>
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
              <Badge variant="neutral">Türkçe → Farsça</Badge>
              <div className="fa-wotd-title" style={{ fontSize: "1.75rem" }}>
                {card.meaning}
              </div>

              {!revealed ? (
                showHint ? (
                  <div className="fa-hint-box">
                    <span className="fa-note">İpucu</span>
                    <span className="fa-translit">
                      {card.translit.slice(0, 2)}... (
                      {card.letters ? card.letters.length : "?"} harf)
                    </span>
                  </div>
                ) : (
                  <p className="fa-note">Farsçasını aklından söyle, cevabı görmek için karta tıkla</p>
                )
              ) : (
                <div className="fa-flashcard-reveal">
                  <div className="fa-text fa-sz-hero" lang="fa">
                    {card.front}
                  </div>
                  <div className="fa-translit">{card.translit}</div>
                  {card.altInfo && <div className="fa-diff">{card.altInfo}</div>}
                  {card.letters && <LetterChips letters={card.letters} />}
                  <p className="fa-note">{card.note}</p>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="fa-text fa-sz-hero" lang="fa">
                {card.front}
              </div>

              {!revealed ? (
                showHint ? (
                  <div className="fa-hint-box">
                    <span className="fa-note">İpucu</span>
                    {card.letters ? (
                      <LetterChips letters={card.letters} />
                    ) : (
                      <span className="fa-translit">{card.category}</span>
                    )}
                  </div>
                ) : (
                  <p className="fa-note">Cevabı görmek için karta tıkla</p>
                )
              ) : (
                <div className="fa-flashcard-reveal">
                  <div className="fa-translit">{card.translit}</div>
                  <div className="fa-wotd-title" style={{ fontSize: "1.35rem" }}>
                    {card.meaning}
                  </div>
                  {card.altInfo && <div className="fa-diff">{card.altInfo}</div>}
                  {card.letters && <LetterChips letters={card.letters} />}
                  <p className="fa-note">{card.note}</p>
                </div>
              )}
            </>
          )}
        </div>
      </FarscaPanel>

      {revealed ? (
        <div className="fa-rate-strip">
          {([1, 2, 3, 4] as const).map((q) => (
            <button
              key={q}
              type="button"
              className={`fa-rate-seg is-r${q}`}
              onClick={() => onRate(q)}
            >
              <span className="fa-rate-label">
                <span className="fa-kbd">{q}</span> {RATE_LABELS[q]}
              </span>
              <span className="fa-rate-sub">{previewIntervalLabel(existingRec, q)}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="fa-study-actions">
          {!showHint && (
            <Button variant="secondary" size="md" onClick={onShowHint}>
              İpucu Göster<span className="fa-kbd">H</span>
            </Button>
          )}
          <Button variant="primary" size="md" onClick={onReveal}>
            Cevabı Göster<span className="fa-kbd">Space</span>
          </Button>
        </div>
      )}

      <div className="fa-shortcuts-strip">
        <span>
          <span className="fa-kbd">Space</span> Çevir
        </span>
        <span>
          <span className="fa-kbd">1</span>–<span className="fa-kbd">4</span> Değerlendir
        </span>
        <span>
          <span className="fa-kbd">R</span> Dinle
        </span>
        <span>
          <span className="fa-kbd">S</span> Yavaş
        </span>
        <span>
          <span className="fa-kbd">H</span> İpucu
        </span>
        <span>
          <span className="fa-kbd">Z</span> Geri Al
        </span>
        <span>
          <span className="fa-kbd">Esc</span> Çık
        </span>
      </div>
    </>
  );
}
