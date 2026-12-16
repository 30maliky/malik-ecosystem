import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Eye,
  RotateCcw,
  Volume2
} from "lucide-react";
import { computeNextSm2, formatSm2Interval, type Sm2Quality } from "@malik/shared";
import {
  Badge,
  Button,
  PageHeader,
  Progress,
  SegmentedControl,
  Select
} from "@malik/ui";
import { ENG_CATEGORIES } from "../data/vocabBank";
import { speakEnglish } from "../speech";
import {
  engActions,
  getAllWords,
  getWordMasteryStatus,
  useEngStore
} from "../store";
import type { EngCategory, EngWord } from "../types";

type QueueScope = "due" | "all" | "new" | "weak";

const RATING_BUTTONS: Array<{
  quality: Sm2Quality;
  label: string;
  keyHint: string;
  tone: "again" | "hard" | "good" | "easy";
}> = [
  { quality: 1, label: "Tekrar", keyHint: "1", tone: "again" },
  { quality: 2, label: "Zor", keyHint: "2", tone: "hard" },
  { quality: 3, label: "İyi", keyHint: "3", tone: "good" },
  { quality: 4, label: "Kolay", keyHint: "4", tone: "easy" }
];

export function FlashcardsPage() {
  const { progress } = useEngStore();
  const allWords = useMemo(() => getAllWords(progress), [progress]);

  const [scope, setScope] = useState<QueueScope>("due");
  const [category, setCategory] = useState<string>("all");
  const [sessionQueue, setSessionQueue] = useState<EngWord[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);

  const filteredPool = useMemo(() => {
    const now = Date.now();
    return allWords.filter((w) => {
      if (category !== "all" && w.category !== (category as EngCategory)) return false;
      const st = getWordMasteryStatus(w.id, progress, now);
      if (scope === "due") return st === "due" || st === "new";
      if (scope === "new") return st === "new";
      if (scope === "weak") {
        const rec = progress.cards[w.id];
        return Boolean(rec && (rec.wrong > 0 || rec.lapses > 0));
      }
      return true;
    });
  }, [allWords, category, scope, progress]);

  // Keep an active stable queue during a session so rating a card doesn't shuffle indices
  const queue = sessionQueue ?? filteredPool;
  const current = queue[index];

  const startFreshQueue = useCallback((pool: EngWord[]) => {
    setSessionQueue([...pool]);
    setIndex(0);
    setFlipped(false);
    setSessionReviewed(0);
  }, []);

  // Reset session when filter changes
  useEffect(() => {
    setSessionQueue(null);
    setIndex(0);
    setFlipped(false);
  }, [scope, category]);

  // Lock shell arrow shortcuts while reviewing cards
  useEffect(() => {
    if (!current) return;
    document.documentElement.dataset.studySession = "true";
    return () => {
      delete document.documentElement.dataset.studySession;
    };
  }, [current]);

  const handleRate = useCallback(
    (quality: Sm2Quality) => {
      if (!current) return;
      const activeList = sessionQueue ?? [...filteredPool];
      engActions.reviewCard(current.id, quality);
      setSessionReviewed((n) => n + 1);

      // If Again (1), append card back to end of session for immediate re-practice
      const nextList = quality === 1 ? [...activeList, current] : activeList;
      setSessionQueue(nextList);
      setIndex((i) => i + 1);
      setFlipped(false);
    },
    [current, sessionQueue, filteredPool]
  );

  // Keyboard shortcuts: Space = flip, 1-4 = rate, S = speak
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!current) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        speakEnglish(current.en);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        handleRate(Number(e.key) as Sm2Quality);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [current, flipped, handleRate]);

  const categoryOptions = useMemo(
    () => [
      { value: "all", label: "Tüm Kategoriler" },
      ...ENG_CATEGORIES.map((c) => ({ value: c, label: c }))
    ],
    []
  );

  const progressPct = queue.length
    ? Math.min(100, Math.round((index / Math.max(1, queue.length)) * 100))
    : 100;

  return (
    <div className="eng-page">
      <PageHeader
        kicker="İNGİLİZCE STÜDYOSU · SM-2"
        title="Aralıklı Kart Tekrarı"
        description="Boşluk (Space) ile kartı çevir, 1–4 ile değerlendir, S ile İngilizce telaffuzu dinle."
        actions={
          <div className="eng-filter-bar">
            <SegmentedControl
              value={scope}
              onChange={(val) => setScope(val as QueueScope)}
              options={[
                { value: "due", label: "Bekleyen" },
                { value: "new", label: "Yeni" },
                { value: "weak", label: "Zayıf" },
                { value: "all", label: "Tümü" }
              ]}
            />
            <div className="eng-select-wrap">
              <Select
                value={category}
                onChange={setCategory}
                options={categoryOptions}
              />
            </div>
          </div>
        }
      />

      {/* Session Progress Bar */}
      <div className="eng-session-bar">
        <Progress value={progressPct} size="sm" variant="accent" showValue={false} />
        <span className="eng-session-meta">
          {Math.min(index, queue.length)} / {queue.length} kart · Bu oturumda {sessionReviewed} tekrar
        </span>
      </div>

      {/* Main Flashcard Stage */}
      {!current ? (
        <section className="eng-empty-stage">
          <CheckCircle2 size={32} strokeWidth={1.7} className="eng-ok-icon" />
          <h2 className="eng-empty-title">
            {sessionReviewed > 0 ? "Harika! Oturum Tamamlandı" : "Bu filtrede bekleyen kart yok"}
          </h2>
          <p className="eng-empty-desc">
            {sessionReviewed > 0
              ? `Bu oturumda ${sessionReviewed} kelimeyi SM-2 algoritmasıyla tekrar ettin.`
              : "Tüm kelimeleri tekrar etmek için filtreyi 'Tümü' yapabilir veya Alıştırma Atölyesi'ne geçebilirsin."}
          </p>
          <div className="eng-empty-actions">
            <Button
              variant="primary"
              leftIcon={<RotateCcw size={14} />}
              onClick={() => {
                setScope("all");
                startFreshQueue(allWords);
              }}
            >
              Tüm Kelimeleri Tekrar Et
            </Button>
          </div>
        </section>
      ) : (
        <article className="eng-flashcard">
          <header className="eng-card-top">
            <div className="eng-card-badges">
              <Badge variant="accent">{current.cefr}</Badge>
              <Badge variant="neutral">{current.pos}</Badge>
              <Badge variant="neutral">{current.category}</Badge>
            </div>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Volume2 size={14} strokeWidth={1.8} />}
              onClick={() => speakEnglish(current.en)}
            >
              Dinle (S)
            </Button>
          </header>

          <div
            className="eng-card-face"
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setFlipped((f) => !f);
            }}
          >
            <div className="eng-word-en">{current.en}</div>
            <div className="eng-word-ipa">{current.ipa}</div>

            {!flipped ? (
              <div className="eng-reveal-hint">
                <Eye size={14} />
                <span>Anlamını ve örnek cümleyi görmek için tıkla veya Space'e bas</span>
              </div>
            ) : (
              <div className="eng-card-back">
                <div className="eng-word-tr">{current.tr}</div>
                <div className="eng-example-box">
                  <div className="eng-example-row">
                    <span className="eng-example-text">“{current.example}”</span>
                    <button
                      type="button"
                      className="eng-audio-btn"
                      aria-label="Örnek cümleyi dinle"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakEnglish(current.example, 0.92);
                      }}
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                </div>
                {current.synonyms && current.synonyms.length > 0 && (
                  <div className="eng-syn-row">
                    <span className="eng-syn-lbl">Eş Anlamlılar:</span>
                    {current.synonyms.map((s) => (
                      <Badge key={s} variant="neutral">
                        {s}
                      </Badge>
                    ))}
                  </div>
                )}
                {current.note && <p className="eng-word-note">{current.note}</p>}
              </div>
            )}
          </div>

          <footer className="eng-card-foot">
            {!flipped ? (
              <Button variant="primary" onClick={() => setFlipped(true)}>
                Cevabı Göster (Space)
              </Button>
            ) : (
              <div className="eng-rate-grid">
                {RATING_BUTTONS.map((btn) => {
                  const preview = computeNextSm2(progress.cards[current.id], btn.quality);
                  return (
                    <button
                      key={btn.quality}
                      type="button"
                      className={`eng-rate-btn is-${btn.tone}`}
                      onClick={() => handleRate(btn.quality)}
                    >
                      <span className="eng-rate-key">{btn.keyHint}</span>
                      <strong>{btn.label}</strong>
                      <span className="eng-rate-int">
                        {formatSm2Interval(preview.intervalDays)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </footer>
        </article>
      )}
    </div>
  );
}
