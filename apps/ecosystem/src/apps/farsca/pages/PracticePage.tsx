import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Card,
  Badge,
  Button,
  Progress,
  SegmentedControl,
  Select,
  Tabs,
  Tooltip,
  useToast
} from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import {
  curriculum,
  farscaActions,
  getAllStudyCards,
  getCardStage,
  getWeakItems,
  isCardDue,
  previewIntervalLabel,
  useFarscaStore
} from "../store";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ShuffleIcon,
  SpeakerIcon,
  UndoIcon
} from "../icons";
import { matchesShortcut, useShortcuts } from "../../../core/shortcuts";
import type { ProgressData, SrsDirection } from "../types";
import {
  formatDuration,
  MODE_LABELS,
  shuffle,
  type ActiveQuiz,
  type BuilderQuestion,
  type QueuedCard,
  type QuizMode
} from "./practice/types";
import { generateQuizQuestions } from "./practice/quizGenerators";

export function PracticePage() {
  const { progress, register, srsDirection, pendingSrsDeck, pendingQuizMode } = useFarscaStore();
  const { toast } = useToast();

  const [mode, setMode] = useState<"lobby" | "session" | "quiz">("lobby");
  const [tab, setTab] = useState<"cards" | "games">("cards");
  const [srsFilter, setSrsFilter] = useState("due");

  // SRS session state
  const [queue, setQueue] = useState<QueuedCard[]>([]);
  const [srsIdx, setSrsIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [sessionEndedEarly, setSessionEndedEarly] = useState(false);
  const [sessionStartedAt, setSessionStartedAt] = useState(() => Date.now());
  const [sessionEndedAt, setSessionEndedAt] = useState<number | null>(null);
  const [reviewedLog, setReviewedLog] = useState<Array<{ card: QueuedCard; quality: 1 | 2 | 3 | 4 }>>(
    []
  );
  const [sessionStats, setSessionStats] = useState<{ 1: number; 2: number; 3: number; 4: number }>({
    1: 0,
    2: 0,
    3: 0,
    4: 0
  });
  const [history, setHistory] = useState<
    Array<{
      index: number;
      quality: 1 | 2 | 3 | 4;
      prevProgress: ProgressData;
      prevQueue: QueuedCard[];
    }>
  >([]);
  const lastSpokenCardKeyRef = useRef<string | null>(null);

  // Quiz state
  const [quizScope, setQuizScope] = useState("all");
  const [quizLength, setQuizLength] = useState(8);
  const [quiz, setQuiz] = useState<ActiveQuiz | null>(null);
  const lastSpokenQuizIdxRef = useRef(-1);

  const allCards = useMemo(() => getAllStudyCards(register), [register]);
  const dueCount = useMemo(
    () => allCards.filter((c) => isCardDue(progress, c.cardId)).length,
    [allCards, progress]
  );
  const weakItems = useMemo(() => getWeakItems(progress, register), [progress, register]);
  const masteredCount = useMemo(
    () => allCards.filter((c) => getCardStage(progress, c.cardId) === "mastered").length,
    [allCards, progress]
  );
  const accuracy =
    progress.stats.totalReviews > 0
      ? Math.round((progress.stats.correctReviews / progress.stats.totalReviews) * 100)
      : 100;

  const getScopedWords = useCallback(() => {
    if (quizScope.startsWith("lesson:")) {
      const lid = quizScope.replace("lesson:", "");
      const subset = curriculum.words.filter((w) => w.lessonId === lid);
      if (subset.length >= 2) return subset;
    }
    return curriculum.words;
  }, [quizScope]);

  const getScopedSentences = useCallback(() => {
    if (quizScope.startsWith("lesson:")) {
      const lid = quizScope.replace("lesson:", "");
      const subset = curriculum.sentences.filter((s) => s.lessonId === lid);
      if (subset.length >= 1) return subset;
    }
    return curriculum.sentences;
  }, [quizScope]);

  const buildQueue = useCallback(
    (filter: string, dir: SrsDirection) => {
      let filtered = allCards;
      if (filter === "due") {
        filtered = allCards.filter((c) => isCardDue(progress, c.cardId));
      } else if (filter === "weak") {
        const weakSet = new Set(weakItems.map((w) => w.cardId));
        filtered = allCards.filter((c) => weakSet.has(c.cardId));
      } else if (filter === "words") {
        filtered = allCards.filter((c) => c.type === "word");
      } else if (filter === "letters") {
        filtered = allCards.filter((c) => c.type === "letter");
      } else if (filter.startsWith("lesson:")) {
        const lid = filter.replace("lesson:", "");
        filtered = allCards.filter((c) => c.lessonId === lid);
      }

      const nextQueue: QueuedCard[] = shuffle(filtered).map((c) => ({
        ...c,
        askReverse:
          c.type === "word" && (dir === "tr-fa" || (dir === "mixed" && Math.random() < 0.5))
      }));

      setQueue(nextQueue);
      setSrsIdx(0);
      setRevealed(false);
      setShowHint(false);
      setSessionEndedEarly(false);
      setSessionStartedAt(Date.now());
      setSessionEndedAt(null);
      setReviewedLog([]);
      setSessionStats({ 1: 0, 2: 0, 3: 0, 4: 0 });
      setHistory([]);
      lastSpokenCardKeyRef.current = null;
    },
    [allCards, progress, weakItems]
  );

  const launchDeck = useCallback(
    (filter: string) => {
      setSrsFilter(filter);
      buildQueue(filter, srsDirection);
      setQuiz(null);
      setMode("session");
    },
    [buildQueue, srsDirection]
  );

  const startQuiz = useCallback(
    (qMode: QuizMode) => {
      const questions = generateQuizQuestions({
        mode: qMode,
        quizLength,
        register,
        allWords: curriculum.words,
        scopedWords: getScopedWords(),
        scopedSentences: getScopedSentences(),
        weakWordIds: weakItems.filter((x) => x.type === "word").map((x) => x.rawId)
      });

      lastSpokenQuizIdxRef.current = -1;
      setQuiz({
        mode: qMode,
        questions,
        index: 0,
        score: 0,
        answeredId: null,
        finished: false,
        startedAt: Date.now(),
        results: []
      });
      setTab("games");
      setMode("quiz");
    },
    [getScopedSentences, getScopedWords, quizLength, register, weakItems]
  );

  useEffect(() => {
    if (pendingSrsDeck) {
      const target = pendingSrsDeck;
      farscaActions.queueSrsDeck(null);
      launchDeck(target);
    } else if (pendingQuizMode) {
      const qm = pendingQuizMode;
      farscaActions.queueQuizMode(null);
      startQuiz(qm);
    }
  }, [pendingSrsDeck, pendingQuizMode, launchDeck, startQuiz]);

  const currentCard = mode === "session" && !sessionEndedEarly ? queue[srsIdx] : undefined;

  useEffect(() => {
    if (mode !== "session" || !currentCard) return;
    if (!progress.settings.autoAudioSrs || currentCard.type !== "word") return;
    const key = `${srsIdx}:${currentCard.cardId}:${revealed ? "back" : "front"}`;
    if (lastSpokenCardKeyRef.current === key) return;
    if (!currentCard.askReverse && !revealed) {
      lastSpokenCardKeyRef.current = key;
      farscaActions.speak(currentCard.speakText || currentCard.front);
    } else if (currentCard.askReverse && revealed) {
      lastSpokenCardKeyRef.current = key;
      farscaActions.speak(currentCard.speakText || currentCard.front);
    }
  }, [mode, currentCard, srsIdx, revealed, progress.settings.autoAudioSrs]);

  useEffect(() => {
    if (mode !== "quiz" || !quiz || quiz.finished) return;
    const q = quiz.questions[quiz.index];
    if (!q) return;
    if (lastSpokenQuizIdxRef.current === quiz.index) return;
    if (
      (q.kind === "builder" && q.isDictation && !q.checked) ||
      (q.kind === "choice" && q.mode === "listening" && !quiz.answeredId)
    ) {
      lastSpokenQuizIdxRef.current = quiz.index;
      farscaActions.speak(q.speakText);
    }
  }, [mode, quiz]);

  const handleRate = useCallback(
    async (quality: 1 | 2 | 3 | 4) => {
      if (!currentCard) return;
      const prevProgress = progress;
      const prevQueue = queue;
      setHistory((prev) => [...prev, { index: srsIdx, quality, prevProgress, prevQueue }]);
      setReviewedLog((prev) => [...prev, { card: currentCard, quality }]);
      setSessionStats((prev) => ({ ...prev, [quality]: prev[quality] + 1 }));
      await farscaActions.submitReview(currentCard.cardId, quality);
      const nextQueueLen = quality === 1 ? queue.length + 1 : queue.length;
      if (quality === 1) {
        setQueue((prev) => {
          const copy = [...prev];
          copy.splice(Math.min(srsIdx + 3, copy.length), 0, currentCard);
          return copy;
        });
      }
      if (srsIdx + 1 >= nextQueueLen) {
        setSessionEndedAt(Date.now());
      }
      setSrsIdx((i) => i + 1);
      setRevealed(false);
      setShowHint(false);
      lastSpokenCardKeyRef.current = null;
    },
    [currentCard, progress, queue, srsIdx]
  );

  const handleUndo = useCallback(async () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setReviewedLog((log) => log.slice(0, -1));
    setQueue(prev.prevQueue);
    setSrsIdx(prev.index);
    setSessionEndedEarly(false);
    setSessionEndedAt(null);
    setSessionStats((s) => ({ ...s, [prev.quality]: Math.max(0, s[prev.quality] - 1) }));
    setRevealed(false);
    setShowHint(false);
    lastSpokenCardKeyRef.current = null;
    await farscaActions.restoreProgress(prev.prevProgress);
  }, [history]);

  const handleBuilderCheck = useCallback(async () => {
    if (!quiz) return;
    const q = quiz.questions[quiz.index];
    if (!q || q.kind !== "builder" || q.checked || q.picked.length !== q.expectedTiles.length) return;
    const ok = q.picked.map((t) => t.text).join("|") === q.expectedTiles.join("|");
    if (!ok && q.cardId) {
      await farscaActions.recordMistake(q.cardId, 1);
    }
    farscaActions.speak(q.speakText);
    setQuiz((prev) => {
      if (!prev) return prev;
      const nextQs = [...prev.questions];
      nextQs[prev.index] = { ...q, checked: true, isCorrect: ok };
      return {
        ...prev,
        questions: nextQs,
        score: prev.score + (ok ? 1 : 0),
        results: [
          ...prev.results,
          {
            fa: q.targetText,
            translit: q.promptTranslit,
            tr: q.promptTr,
            speakText: q.speakText,
            isCorrect: ok
          }
        ]
      };
    });
  }, [quiz]);

  const handleChoicePick = useCallback(
    async (optId: string) => {
      if (!quiz || quiz.answeredId) return;
      const q = quiz.questions[quiz.index];
      if (!q || q.kind !== "choice") return;
      const isCorrect = optId === q.correctId;
      if (isCorrect) {
        if (q.cardId && quiz.mode === "weakness") {
          await farscaActions.recordMistake(q.cardId, -1);
        }
      } else if (q.cardId) {
        await farscaActions.recordMistake(q.cardId, 1);
      }
      farscaActions.speak(q.speakText);
      const correctOpt = q.options.find((o) => o.id === q.correctId);
      setQuiz((prev) =>
        prev
          ? {
              ...prev,
              answeredId: optId,
              score: prev.score + (isCorrect ? 1 : 0),
              results: [
                ...prev.results,
                {
                  fa: q.promptFa,
                  translit: q.promptHint || "",
                  tr: correctOpt?.label || q.explanation,
                  speakText: q.speakText,
                  isCorrect
                }
              ]
            }
          : prev
      );
    },
    [quiz]
  );

  const handleNextQuestion = useCallback(async () => {
    if (!quiz) return;
    if (quiz.index + 1 >= quiz.questions.length) {
      await farscaActions.recordStat("quiz");
      setQuiz((prev) => (prev ? { ...prev, finished: true, endedAt: Date.now() } : prev));
    } else {
      setQuiz((prev) => (prev ? { ...prev, index: prev.index + 1, answeredId: null } : prev));
    }
  }, [quiz]);

  const shortcuts = useShortcuts();

  useEffect(() => {
    if (mode === "lobby") return;
    document.documentElement.dataset.studySession = "true";
    return () => {
      delete document.documentElement.dataset.studySession;
    };
  }, [mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        document.documentElement.dataset.overlayLock === "true" ||
        document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      ) {
        return;
      }
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape" && mode !== "lobby") {
        e.preventDefault();
        if (mode === "session") {
          if (currentCard) {
            setSessionEndedEarly(true);
            setSessionEndedAt(Date.now());
          } else {
            setMode("lobby");
          }
        } else if (mode === "quiz" && quiz) {
          if (!quiz.finished) {
            setQuiz((prev) =>
              prev ? { ...prev, finished: true, endedEarly: true, endedAt: Date.now() } : prev
            );
          } else {
            setQuiz(null);
            setMode("lobby");
          }
        }
        return;
      }

      if (mode === "session") {
        if (matchesShortcut(e, shortcuts.studyUndo) && history.length > 0) {
          e.preventDefault();
          void handleUndo();
          return;
        }
        if (!currentCard) return;
        if (matchesShortcut(e, shortcuts.studyReveal)) {
          e.preventDefault();
          if (!revealed) setRevealed(true);
        } else if (matchesShortcut(e, shortcuts.studySpeak)) {
          farscaActions.speak(currentCard.speakText || currentCard.front);
        } else if (matchesShortcut(e, shortcuts.studySolution)) {
          farscaActions.speak(currentCard.speakText || currentCard.front, 0.72);
        } else if (matchesShortcut(e, shortcuts.studyHint) && !revealed && !showHint) {
          setShowHint(true);
        } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
          void handleRate(Number(e.key) as 1 | 2 | 3 | 4);
        }
        return;
      }

      if (mode === "quiz" && quiz && !quiz.finished) {
        const q = quiz.questions[quiz.index];
        if (!q) return;
        if (matchesShortcut(e, shortcuts.studySpeak)) {
          farscaActions.speak(q.speakText);
          return;
        }
        if (matchesShortcut(e, shortcuts.studySolution)) {
          farscaActions.speak(q.speakText, 0.72);
          return;
        }
        if (q.kind === "builder") {
          if (!q.checked && e.key === "Backspace" && q.picked.length > 0) {
            e.preventDefault();
            setQuiz((prev) => {
              if (!prev) return prev;
              const nextQs = [...prev.questions];
              const cur = nextQs[prev.index] as BuilderQuestion;
              nextQs[prev.index] = { ...cur, picked: cur.picked.slice(0, -1) };
              return { ...prev, questions: nextQs };
            });
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (!q.checked) void handleBuilderCheck();
            else void handleNextQuestion();
          }
        } else {
          if (!quiz.answeredId && ["1", "2", "3", "4"].includes(e.key)) {
            const opt = q.options[Number(e.key) - 1];
            if (opt) {
              e.preventDefault();
              void handleChoicePick(opt.id);
            }
          } else if (quiz.answeredId && (e.key === "Enter" || e.code === "Space")) {
            e.preventDefault();
            void handleNextQuestion();
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    mode,
    history.length,
    handleUndo,
    currentCard,
    revealed,
    showHint,
    handleRate,
    quiz,
    handleBuilderCheck,
    handleNextQuestion,
    handleChoicePick,
    shortcuts
  ]);

  const deckTitle = useMemo(() => {
    if (srsFilter === "due") return "Tekrar Zamanı Gelenler";
    if (srsFilter === "weak") return "Zayıf Noktalarım";
    if (srsFilter === "all") return "Tüm Kartlar";
    if (srsFilter === "words") return "Sadece Kelimeler";
    if (srsFilter === "letters") return "Sadece Harfler";
    if (srsFilter.startsWith("lesson:")) {
      const lid = srsFilter.replace("lesson:", "");
      const l = curriculum.lessons.find((x) => x.id === lid);
      return l ? `Ders ${l.number}: ${l.title}` : "Ders";
    }
    return "Deste";
  }, [srsFilter]);

  const lessonDecks = useMemo(
    () =>
      curriculum.lessons.map((l) => {
        const lCards = allCards.filter((c) => c.lessonId === l.id);
        const lDue = lCards.filter((c) => isCardDue(progress, c.cardId)).length;
        const studied = lCards.filter((c) => getCardStage(progress, c.cardId) !== "new").length;
        const pct = lCards.length ? Math.round((studied / lCards.length) * 100) : 0;
        return { ...l, total: lCards.length, due: lDue, pct };
      }),
    [allCards, progress]
  );

  const scopeOptions = useMemo(
    () => [
      { value: "all", label: `Tüm Dersler (${curriculum.words.length} kelime)` },
      ...curriculum.lessons
        .slice()
        .reverse()
        .map((l) => ({
          value: `lesson:${l.id}`,
          label: `Ders ${l.number}: ${l.title.slice(0, 26)} (${l.wordIds.length})`
        }))
    ],
    []
  );

  // ==================== SRS SESSION ====================
  if (mode === "session") {
    const total = queue.length;
    const done = Math.min(srsIdx, total);
    const pct = total ? Math.round((done / total) * 100) : 100;
    const totalRated = sessionStats[1] + sessionStats[2] + sessionStats[3] + sessionStats[4];
    const existingRec = currentCard ? progress.cards[currentCard.cardId] : undefined;

    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <div className="fa-study-wrap">
          {currentCard && (
            <div className="fa-session-bar">
              <div className="fa-session-bar-inner">
                <div className="fa-toolbar-group">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<ArrowLeftIcon size={13} />}
                    onClick={() => {
                      setSessionEndedEarly(true);
                      setSessionEndedAt(Date.now());
                    }}
                  >
                    Bitir
                  </Button>
                  <span className="fa-session-title">{deckTitle}</span>
                </div>

                <div className="fa-toolbar-group">
                  {totalRated > 0 && (
                    <div className="fa-session-stats-pill">
                      <span className="fa-c-danger">{sessionStats[1]}</span>
                      <span className="fa-c-warn">{sessionStats[2]}</span>
                      <span className="fa-c-accent">{sessionStats[3]}</span>
                      <span className="fa-c-ok">{sessionStats[4]}</span>
                    </div>
                  )}
                  {history.length > 0 && (
                    <Tooltip content="Önceki karta dön (Z)" placement="top">
                      <Button
                        variant="secondary"
                        size="sm"
                        iconOnly
                        onClick={() => void handleUndo()}
                        aria-label="Geri al"
                      >
                        <UndoIcon size={14} />
                      </Button>
                    </Tooltip>
                  )}
                  <Tooltip content="Desteyi karıştır" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      onClick={() => {
                        buildQueue(srsFilter, srsDirection);
                        toast({ variant: "info", title: "Deste karıştırıldı" });
                      }}
                      aria-label="Karıştır"
                    >
                      <ShuffleIcon size={14} />
                    </Button>
                  </Tooltip>
                  <Badge variant="neutral">
                    {total ? `${Math.min(srsIdx + 1, total)} / ${total}` : "0 / 0"}
                  </Badge>
                  <span className="fa-session-pct">%{pct}</span>
                </div>
              </div>
              <div className="fa-session-rail" aria-hidden="true">
                <div className="fa-session-rail-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          {!currentCard ? (
            (() => {
              const correctRated = sessionStats[2] + sessionStats[3] + sessionStats[4];
              const sessionAcc = totalRated > 0 ? Math.round((correctRated / totalRated) * 100) : 0;
              const ringRadius = 23;
              const ringCirc = 2 * Math.PI * ringRadius;
              const ringOffset = ringCirc - (sessionAcc / 100) * ringCirc;
              const elapsed = formatDuration((sessionEndedAt ?? Date.now()) - sessionStartedAt);
              const hasRemaining = sessionEndedEarly && srsIdx < queue.length;
              const sortedLog = [...reviewedLog].sort((a, b) => a.quality - b.quality);
              const qMeta: Record<
                1 | 2 | 3 | 4,
                { label: string; variant: "danger" | "warning" | "accent" | "success" }
              > = {
                1: { label: "Tekrar", variant: "danger" },
                2: { label: "Zor", variant: "warning" },
                3: { label: "İyi", variant: "accent" },
                4: { label: "Kolay", variant: "success" }
              };

              return (
                <>
                  <section className="fa-dash-hero" aria-label="Oturum özeti">
                    <div className="fa-dash-hero-left">
                      <div className="fa-ring-wrap" aria-label={`Oturum doğruluğu %${sessionAcc}`}>
                        <svg width="56" height="56" className="fa-ring-svg">
                          <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="fa-ring-track" />
                          <circle
                            cx="28"
                            cy="28"
                            r={ringRadius}
                            strokeWidth="4.5"
                            strokeDasharray={ringCirc}
                            strokeDashoffset={ringOffset}
                            className={`fa-ring-fill${sessionAcc >= 75 ? " is-ok" : sessionAcc < 50 && totalRated > 0 ? " is-danger" : ""}`}
                          />
                        </svg>
                        <span className="fa-ring-pct">%{sessionAcc}</span>
                      </div>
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
                        <Button variant="secondary" size="md" onClick={() => setMode("lobby")}>
                          Destelere Dön
                        </Button>
                        {hasRemaining ? (
                          <Button
                            variant="primary"
                            size="md"
                            onClick={() => {
                              setSessionEndedEarly(false);
                              setSessionEndedAt(null);
                            }}
                          >
                            Devam Et ({queue.length - srsIdx})
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="md"
                            onClick={() => buildQueue(srsFilter, srsDirection)}
                          >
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
                        style={{ width: `${totalRated ? (sessionStats[4] / totalRated) * 100 : 0}%` }}
                      />
                      <div
                        className="fa-mem-seg-consolidating"
                        style={{ width: `${totalRated ? (sessionStats[3] / totalRated) * 100 : 0}%` }}
                      />
                      <div
                        className="fa-mem-seg-learning"
                        style={{ width: `${totalRated ? (sessionStats[2] / totalRated) * 100 : 0}%` }}
                      />
                      <div
                        className="fa-mem-seg-danger"
                        style={{ width: `${totalRated ? (sessionStats[1] / totalRated) * 100 : 0}%` }}
                      />
                    </div>

                    <div className="fa-summary-strip">
                      {([
                        { q: 1 as const, label: "Tekrar", dot: "is-danger", valCls: "fa-c-danger" },
                        { q: 2 as const, label: "Zor", dot: "is-warn", valCls: "fa-c-warn" },
                        { q: 3 as const, label: "İyi", dot: "is-accent", valCls: "fa-c-accent" },
                        { q: 4 as const, label: "Kolay", dot: "is-ok", valCls: "fa-c-ok" }
                      ]).map((item) => {
                        const count = sessionStats[item.q];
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
                          const meta = qMeta[entry.quality];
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
                                    onClick={() =>
                                      farscaActions.speak(entry.card.speakText || entry.card.front)
                                    }
                                    aria-label="Dinle"
                                  >
                                    <SpeakerIcon size={15} />
                                  </Button>
                                </Tooltip>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    farscaActions.speak(
                                      entry.card.speakText || entry.card.front,
                                      0.72
                                    )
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
            })()
          ) : (
            <>
              <FarscaPanel
                className="fa-flashcard"
                title={
                  <div className="fa-row">
                    <Badge variant="accent">
                      Ders {currentCard.lessonId.replace("ders-", "")} · {currentCard.category}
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
                        onClick={() => farscaActions.speak(currentCard.speakText || currentCard.front)}
                        aria-label="Dinle"
                      >
                        <SpeakerIcon size={15} />
                      </Button>
                    </Tooltip>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => farscaActions.speak(currentCard.speakText || currentCard.front, 0.72)}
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
                    if (!revealed) setRevealed(true);
                  }}
                >
                  {currentCard.askReverse ? (
                    <>
                      <Badge variant="neutral">Türkçe → Farsça</Badge>
                      <div className="fa-wotd-title" style={{ fontSize: "1.75rem" }}>
                        {currentCard.meaning}
                      </div>

                      {!revealed ? (
                        showHint ? (
                          <div className="fa-hint-box">
                            <span className="fa-note">İpucu</span>
                            <span className="fa-translit">
                              {currentCard.translit.slice(0, 2)}... (
                              {currentCard.letters ? currentCard.letters.length : "?"} harf)
                            </span>
                          </div>
                        ) : (
                          <p className="fa-note">
                            Farsçasını aklından söyle, cevabı görmek için karta tıkla
                          </p>
                        )
                      ) : (
                        <div className="fa-flashcard-reveal">
                          <div className="fa-text fa-sz-hero" lang="fa">
                            {currentCard.front}
                          </div>
                          <div className="fa-translit">{currentCard.translit}</div>
                          {currentCard.altInfo && <div className="fa-diff">{currentCard.altInfo}</div>}
                          {currentCard.letters && (
                            <div className="fa-letter-chips is-center">
                              {currentCard.letters.map((ch, i) => (
                                <span key={`${ch}-${i}`} className="fa-text fa-letter-chip" lang="fa">
                                  {ch}
                                </span>
                              ))}
                            </div>
                          )}
                          <p className="fa-note">{currentCard.note}</p>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="fa-text fa-sz-hero" lang="fa">
                        {currentCard.front}
                      </div>

                      {!revealed ? (
                        showHint ? (
                          <div className="fa-hint-box">
                            <span className="fa-note">İpucu</span>
                            {currentCard.letters ? (
                              <div className="fa-letter-chips is-center">
                                {currentCard.letters.map((ch, i) => (
                                  <span key={`${ch}-${i}`} className="fa-text fa-letter-chip" lang="fa">
                                    {ch}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="fa-translit">{currentCard.category}</span>
                            )}
                          </div>
                        ) : (
                          <p className="fa-note">Cevabı görmek için karta tıkla</p>
                        )
                      ) : (
                        <div className="fa-flashcard-reveal">
                          <div className="fa-translit">{currentCard.translit}</div>
                          <div className="fa-wotd-title" style={{ fontSize: "1.35rem" }}>
                            {currentCard.meaning}
                          </div>
                          {currentCard.altInfo && <div className="fa-diff">{currentCard.altInfo}</div>}
                          {currentCard.letters && (
                            <div className="fa-letter-chips is-center">
                              {currentCard.letters.map((ch, i) => (
                                <span key={`${ch}-${i}`} className="fa-text fa-letter-chip" lang="fa">
                                  {ch}
                                </span>
                              ))}
                            </div>
                          )}
                          <p className="fa-note">{currentCard.note}</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </FarscaPanel>

              {revealed ? (
                <div className="fa-rate-strip">
                  {([1, 2, 3, 4] as const).map((q) => {
                    const labels = { 1: "Tekrar", 2: "Zor", 3: "İyi", 4: "Kolay" };
                    return (
                      <button
                        key={q}
                        type="button"
                        className={`fa-rate-seg is-r${q}`}
                        onClick={() => void handleRate(q)}
                      >
                        <span className="fa-rate-label">
                          <span className="fa-kbd">{q}</span> {labels[q]}
                        </span>
                        <span className="fa-rate-sub">{previewIntervalLabel(existingRec, q)}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="fa-study-actions">
                  {!showHint && (
                    <Button variant="secondary" size="md" onClick={() => setShowHint(true)}>
                      İpucu Göster<span className="fa-kbd">H</span>
                    </Button>
                  )}
                  <Button variant="primary" size="md" onClick={() => setRevealed(true)}>
                    Cevabı Göster<span className="fa-kbd">Space</span>
                  </Button>
                </div>
              )}

              <div className="fa-shortcuts-strip">
                <span><span className="fa-kbd">Space</span> Çevir</span>
                <span><span className="fa-kbd">1</span>–<span className="fa-kbd">4</span> Değerlendir</span>
                <span><span className="fa-kbd">R</span> Dinle</span>
                <span><span className="fa-kbd">S</span> Yavaş</span>
                <span><span className="fa-kbd">H</span> İpucu</span>
                <span><span className="fa-kbd">Z</span> Geri Al</span>
                <span><span className="fa-kbd">Esc</span> Çık</span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ==================== INTERACTIVE QUIZ ====================
  if (mode === "quiz" && quiz) {
    const totalQ = quiz.questions.length;
    const pct = totalQ ? Math.round(((quiz.finished ? totalQ : quiz.index) / totalQ) * 100) : 100;

    if (quiz.finished) {
      const answeredCount = quiz.results.length;
      const wrongCount = Math.max(0, answeredCount - quiz.score);
      const skippedCount = Math.max(0, totalQ - answeredCount);
      const scorePct = answeredCount > 0 ? Math.round((quiz.score / answeredCount) * 100) : 0;
      const ringRadius = 23;
      const ringCirc = 2 * Math.PI * ringRadius;
      const ringOffset = ringCirc - (scorePct / 100) * ringCirc;
      const elapsed = formatDuration((quiz.endedAt ?? Date.now()) - quiz.startedAt);
      const sortedResults = [...quiz.results].sort((a, b) => Number(a.isCorrect) - Number(b.isCorrect));

      return (
        <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
          <div className="fa-study-wrap">
            <section className="fa-dash-hero" aria-label="Test özeti">
              <div className="fa-dash-hero-left">
                <div className="fa-ring-wrap" aria-label={`Test doğruluğu %${scorePct}`}>
                  <svg width="56" height="56" className="fa-ring-svg">
                    <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="fa-ring-track" />
                    <circle
                      cx="28"
                      cy="28"
                      r={ringRadius}
                      strokeWidth="4.5"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                      className={`fa-ring-fill${scorePct >= 75 ? " is-ok" : scorePct < 50 && answeredCount > 0 ? " is-danger" : ""}`}
                    />
                  </svg>
                  <span className="fa-ring-pct">%{scorePct}</span>
                </div>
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
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setQuiz(null);
                      setMode("lobby");
                    }}
                  >
                    Alıştırmalara Dön
                  </Button>
                  <Button variant="primary" size="md" onClick={() => startQuiz(quiz.mode)}>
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
                    <span className="fa-summary-cell-pct">
                      %{totalQ ? Math.round((quiz.score / totalQ) * 100) : 0}
                    </span>
                  </div>
                  <div className="fa-summary-cell-val fa-c-ok">{quiz.score}</div>
                </div>
                <div className="fa-summary-cell">
                  <div className="fa-summary-cell-head">
                    <span className="fa-summary-cell-lbl">
                      <span className="fa-dot is-danger" />
                      Yanlış
                    </span>
                    <span className="fa-summary-cell-pct">
                      %{totalQ ? Math.round((wrongCount / totalQ) * 100) : 0}
                    </span>
                  </div>
                  <div className="fa-summary-cell-val fa-c-danger">{wrongCount}</div>
                </div>
                <div className="fa-summary-cell">
                  <div className="fa-summary-cell-head">
                    <span className="fa-summary-cell-lbl">
                      <span className="fa-dot is-muted" />
                      Kalan
                    </span>
                    <span className="fa-summary-cell-pct">
                      %{totalQ ? Math.round((skippedCount / totalQ) * 100) : 0}
                    </span>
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
        </div>
      );
    }

    const q = quiz.questions[quiz.index];
    if (!q) {
      return (
        <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
          <FarscaPanel title="Bu mod için uygun soru bulunamadı">
            <p className="fa-note" style={{ margin: "0 0 12px" }}>
              Seçili derste bu alıştırma türüne uygun kart yok. Başka bir ders veya mod seçebilirsin.
            </p>
            <Button variant="secondary" size="sm" onClick={() => setMode("lobby")}>
              Alıştırmalara Dön
            </Button>
          </FarscaPanel>
        </div>
      );
    }

    if (q.kind === "builder") {
      const pickedUids = new Set(q.picked.map((p) => p.uid));
      return (
        <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
          <div className="fa-study-wrap">
            <div className="fa-session-bar">
              <div className="fa-session-bar-inner">
                <div className="fa-toolbar-group">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<ArrowLeftIcon size={13} />}
                    onClick={() => {
                      setQuiz(null);
                      setMode("lobby");
                    }}
                  >
                    Alıştırmalar
                  </Button>
                  <span className="fa-session-title">{MODE_LABELS[quiz.mode]}</span>
                </div>
                <div className="fa-toolbar-group">
                  <Badge variant="success">{quiz.score} doğru</Badge>
                  <Badge variant="neutral">
                    {quiz.index + 1} / {totalQ}
                  </Badge>
                  <span className="fa-session-pct">%{pct}</span>
                </div>
              </div>
              <div className="fa-session-rail" aria-hidden="true">
                <div className="fa-session-rail-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>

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
                  <Button variant="secondary" size="sm" onClick={() => farscaActions.speak(q.speakText, 0.72)}>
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
                      onClick={() =>
                        setQuiz((prev) => {
                          if (!prev) return prev;
                          const nextQs = [...prev.questions];
                          const cur = nextQs[prev.index] as BuilderQuestion;
                          nextQs[prev.index] = {
                            ...cur,
                            picked: cur.picked.filter((_, i) => i !== idx)
                          };
                          return { ...prev, questions: nextQs };
                        })
                      }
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
                        onClick={() =>
                          setQuiz((prev) => {
                            if (!prev) return prev;
                            const nextQs = [...prev.questions];
                            const cur = nextQs[prev.index] as BuilderQuestion;
                            nextQs[prev.index] = { ...cur, picked: [...cur.picked, tile] };
                            return { ...prev, questions: nextQs };
                          })
                        }
                      >
                        {tile.text}
                      </button>
                    );
                  })}
                </div>
              </div>
            </FarscaPanel>

            {!q.checked ? (
              <div className="fa-row" style={{ justifyContent: "center" }}>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() =>
                    setQuiz((prev) => {
                      if (!prev) return prev;
                      const nextQs = [...prev.questions];
                      const cur = nextQs[prev.index] as BuilderQuestion;
                      nextQs[prev.index] = { ...cur, picked: [] };
                      return { ...prev, questions: nextQs };
                    })
                  }
                >
                  Temizle
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  disabled={q.picked.length !== q.expectedTiles.length}
                  onClick={() => void handleBuilderCheck()}
                >
                  Kontrol Et
                </Button>
              </div>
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
                  <Button variant="primary" size="md" onClick={() => void handleNextQuestion()}>
                    {quiz.index + 1 === totalQ ? "Sonucu Gör" : "Sonraki"}
                  </Button>
                </div>
              </FarscaPanel>
            )}
          </div>
        </div>
      );
    }

    const isListeningHidden = q.mode === "listening" && !quiz.answeredId;
    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <div className="fa-study-wrap">
          <div className="fa-session-bar">
            <div className="fa-session-bar-inner">
              <div className="fa-toolbar-group">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<ArrowLeftIcon size={13} />}
                  onClick={() => {
                    setQuiz(null);
                    setMode("lobby");
                  }}
                >
                  Alıştırmalar
                </Button>
                <span className="fa-session-title">{MODE_LABELS[quiz.mode]}</span>
              </div>
              <div className="fa-toolbar-group">
                <Badge variant="success">{quiz.score} doğru</Badge>
                <Badge variant="neutral">
                  {quiz.index + 1} / {totalQ}
                </Badge>
                <span className="fa-session-pct">%{pct}</span>
              </div>
            </div>
            <div className="fa-session-rail" aria-hidden="true">
              <div className="fa-session-rail-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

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
                <Button variant="secondary" size="sm" onClick={() => farscaActions.speak(q.speakText, 0.72)}>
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
                  onClick={() => void handleChoicePick(opt.id)}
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
                <Button variant="primary" size="md" onClick={() => void handleNextQuestion()}>
                  {quiz.index + 1 === totalQ ? "Sonucu Gör" : "Sonraki"}
                </Button>
              </div>
            </FarscaPanel>
          ) : (
            <div className="fa-shortcuts-strip">
              <span><span className="fa-kbd">1</span>–<span className="fa-kbd">4</span> Seç</span>
              <span><span className="fa-kbd">R</span> Dinle</span>
              <span><span className="fa-kbd">S</span> Yavaş</span>
              <span><span className="fa-kbd">Esc</span> Çık</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== LOBBY ====================
  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <Card
        variant="header"
        kicker="ALIŞTIRMALAR · SM-2"
        title="Tekrar & Test Merkezi"
        description={`${dueCount} kart tekrar bekliyor · ${masteredCount} kalıcı · %${accuracy} doğruluk`}
        badges={
          <Badge variant={dueCount > 0 ? "accent" : "success"} dot>
            {dueCount > 0 ? `${dueCount} bekliyor` : "Tamamlandı"}
          </Badge>
        }
        actions={
          <Button
            variant="primary"
            size="md"
            rightIcon={<ArrowRightIcon size={14} />}
            onClick={() => launchDeck("due")}
          >
            Tekrara Başla
          </Button>
        }
      />

      <div className="fa-toolbar">
        <Tabs
          value={tab}
          onChange={(v) => setTab(v as "cards" | "games")}
          items={[
            { id: "cards", label: "Akıllı Kartlar" },
            { id: "games", label: "Etkileşimli Testler" }
          ]}
        />

        {tab === "cards" ? (
          <SegmentedControl
            value={srsDirection}
            onChange={(v) => farscaActions.setSrsDirection(v as SrsDirection)}
            options={[
              { value: "fa-tr", label: "Farsça → TR" },
              { value: "tr-fa", label: "TR → Farsça" },
              { value: "mixed", label: "Karışık" }
            ]}
          />
        ) : (
          <div className="fa-toolbar-group">
            <div style={{ width: "min(240px, 100%)", flex: "1 1 180px" }}>
              <Select value={quizScope} onChange={setQuizScope} options={scopeOptions} />
            </div>
            <SegmentedControl
              value={String(quizLength)}
              onChange={(v) => setQuizLength(Number(v))}
              options={[
                { value: "5", label: "5 soru" },
                { value: "8", label: "8 soru" },
                { value: "12", label: "12 soru" }
              ]}
            />
          </div>
        )}
      </div>

      {tab === "cards" ? (
        <>
          <div className="fa-deck-strip">
            <button type="button" className="fa-deck-cell" onClick={() => launchDeck("due")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Tekrar Zamanı</span>
                <span className="fa-deck-count is-accent">{dueCount}</span>
              </div>
              <div className="fa-action-card-desc">Bugün tekrar etmen gerekenler</div>
            </button>

            <button type="button" className="fa-deck-cell" onClick={() => launchDeck("weak")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Zayıf Noktalar</span>
                <span className={`fa-deck-count${weakItems.length > 0 ? " is-danger" : ""}`}>
                  {weakItems.length}
                </span>
              </div>
              <div className="fa-action-card-desc">Hata yaptığın kartlara odaklan</div>
            </button>

            <button type="button" className="fa-deck-cell" onClick={() => launchDeck("words")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Tüm Kelimeler</span>
                <span className="fa-deck-count">{curriculum.words.length}</span>
              </div>
              <div className="fa-action-card-desc">Sadece kelime hazinesi pratiği</div>
            </button>

            <button type="button" className="fa-deck-cell" onClick={() => launchDeck("letters")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Tüm Harfler</span>
                <span className="fa-deck-count">{curriculum.letters.length}</span>
              </div>
              <div className="fa-action-card-desc">Alfabe ses ve form tekrarı</div>
            </button>
          </div>

          <FarscaPanel
            title={`Derslere Göre Desteler (${lessonDecks.length})`}
            description="İstediğin dersin kartlarını tek tıkla çalış"
            action={
              <Button variant="secondary" size="sm" onClick={() => launchDeck("all")}>
                Tüm Kartlar ({allCards.length})
              </Button>
            }
            noPadding
          >
            <div className="fa-dash-lesson-list">
              {lessonDecks
                .slice()
                .reverse()
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="fa-dash-lesson-row"
                    onClick={() => launchDeck(`lesson:${d.id}`)}
                  >
                    <Badge variant="neutral">D{d.number}</Badge>
                    <div className="fa-lesson-item-copy">
                      <span className="fa-dash-lesson-title">{d.title}</span>
                      <span className="fa-note">
                        {d.total} kart · {d.due > 0 ? `${d.due} bekliyor` : "Tamamlandı"}
                      </span>
                    </div>
                    <Progress value={d.pct} size="sm" showValue={false} />
                    <span className="fa-dash-lesson-pct">%{d.pct}</span>
                  </button>
                ))}
            </div>
          </FarscaPanel>
        </>
      ) : (
        <div className="fa-quiz-grid">
          <button type="button" className="fa-quiz-card" onClick={() => startQuiz("builder")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">01</span>
              <Badge variant="accent">Klavyesiz</Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Kelime & Cümle İnşa Et</div>
              <div className="fa-action-card-desc">
                Dağınık harf ve kelime kartlarını sağdan sola sıraya dizerek kelime ve cümle kur.
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => startQuiz("reading")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">02</span>
              <span className="fa-kbd">1–4</span>
            </div>
            <div>
              <div className="fa-action-card-title">Okuma & Anlam Testi</div>
              <div className="fa-action-card-desc">
                Farsça kelimeyi oku, doğru Türkçe anlamını ve okunuşunu hızlıca seç ({getScopedWords().length} kelime).
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => startQuiz("listening")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">03</span>
              <Badge variant="warning">Yazı Gizli</Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Kulak Eğitimi (Dinle & Bul)</div>
              <div className="fa-action-card-desc">
                Ekranda yazı yok! Sadece İran Farsçası telaffuzu dinleyerek doğru kelimeyi yakala.
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => startQuiz("detective")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">04</span>
              <span className="fa-kbd">1–4</span>
            </div>
            <div>
              <div className="fa-action-card-title">Harf Dedektifi</div>
              <div className="fa-action-card-desc">
                Birleşik yazılmış Farsça kelimenin hangi harflerden oluştuğunu analiz et.
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => startQuiz("dictation")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">05</span>
              <Badge variant="accent">Dikte</Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Dinle & Harfleri Diz</div>
              <div className="fa-action-card-desc">
                Anlam gizli! Sadece İran Farsçası sesi dinleyerek duyduğun kelimenin harflerini diz.
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card is-danger" onClick={() => startQuiz("weakness")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">06</span>
              <Badge variant={weakItems.length > 0 ? "danger" : "neutral"}>
                {weakItems.length} kayıt
              </Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Zayıf Nokta Antrenmanı</div>
              <div className="fa-action-card-desc">
                {weakItems.length > 0
                  ? `Hata yaptığın ${weakItems.length} kayda odaklanan kişisel telafi testi.`
                  : "Hata yaptığın kelimeler biriktikçe buraya özel sorular gelir."}
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
