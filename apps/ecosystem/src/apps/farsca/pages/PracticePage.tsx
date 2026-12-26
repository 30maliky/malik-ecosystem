import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, useToast } from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import {
  curriculum,
  farscaActions,
  getAllStudyCards,
  getCardStage,
  getWeakItems,
  isCardDue,
  useFarscaStore
} from "../store";
import type { SrsDirection } from "../types";
import { generateQuizQuestions } from "./practice/quizGenerators";
import {
  addPickedTile,
  advanceQuiz,
  applyBuilderCheck,
  applyChoicePick,
  buildLessonDecks,
  buildQueuedCards,
  buildScopeOptions,
  clearPickedTiles,
  computeAccuracy,
  filterDeckCards,
  getDeckTitle,
  isBuilderAnswerCorrect,
  pickScopedItems,
  popPickedTile,
  quizProgressPct,
  removePickedTile,
  requeueCard,
  type Quality,
  type UndoEntry
} from "./practice/logic";
import type { ActiveQuiz, QueuedCard, QuizMode } from "./practice/types";
import { SrsSessionBar } from "./practice/SrsSessionBar";
import { Flashcard } from "./practice/Flashcard";
import { BuilderQuestionView } from "./practice/BuilderQuestionView";
import { ChoiceQuestionView } from "./practice/ChoiceQuestionView";
import { PracticeLobby } from "./practice/PracticeLobby";
import { usePracticeKeyboard } from "./practice/usePracticeKeyboard";

export function PracticePage() {
  const { progress, register, srsDirection, pendingSrsDeck, pendingQuizMode, curriculumVersion } =
    useFarscaStore();
  const { toast } = useToast();

  const [mode, setMode] = useState<"lobby" | "session" | "quiz">("lobby");
  const [tab, setTab] = useState<"cards" | "games">("cards");
  const [srsFilter, setSrsFilter] = useState("due");

  // SRS session state
  const [queue, setQueue] = useState<QueuedCard[]>([]);
  const [srsIdx, setSrsIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [history, setHistory] = useState<UndoEntry[]>([]);
  const lastSpokenCardKeyRef = useRef<string | null>(null);

  // Quiz state
  const [quizScope, setQuizScope] = useState("all");
  const [quizLength, setQuizLength] = useState(8);
  const [quiz, setQuiz] = useState<ActiveQuiz | null>(null);
  const lastSpokenQuizIdxRef = useRef(-1);

  const allCards = useMemo(() => getAllStudyCards(register), [register, curriculumVersion]);
  const dueCount = useMemo(
    () => allCards.filter((c) => isCardDue(progress, c.cardId)).length,
    [allCards, progress]
  );
  const weakItems = useMemo(() => getWeakItems(progress, register), [progress, register]);
  const masteredCount = useMemo(
    () => allCards.filter((c) => getCardStage(progress, c.cardId) === "mastered").length,
    [allCards, progress]
  );
  const accuracy = computeAccuracy(progress.stats);

  const scopedWords = useMemo(
    () => pickScopedItems(curriculum.words, quizScope, 2),
    [quizScope, curriculumVersion]
  );
  const scopedSentences = useMemo(
    () => pickScopedItems(curriculum.sentences, quizScope, 1),
    [quizScope, curriculumVersion]
  );

  const launchDeck = useCallback(
    (filter: string) => {
      const weakSet = new Set(weakItems.map((w) => w.cardId));
      const filtered = filterDeckCards(
        allCards,
        filter,
        (cardId) => isCardDue(progress, cardId),
        weakSet
      );
      if (filtered.length === 0) {
        toast({
          variant: "info",
          title: "Bu destede kart yok",
          description: "Başka bir deste veya hızlı test seçebilirsin."
        });
        return;
      }
      setSrsFilter(filter);
      setQueue(buildQueuedCards(filtered, srsDirection));
      setSrsIdx(0);
      setRevealed(false);
      setHistory([]);
      lastSpokenCardKeyRef.current = null;
      setQuiz(null);
      setMode("session");
    },
    [allCards, progress, srsDirection, toast, weakItems]
  );

  const startQuiz = useCallback(
    (qMode: QuizMode) => {
      const questions = generateQuizQuestions({
        mode: qMode,
        quizLength,
        register,
        allLetters: curriculum.letters,
        allWords: curriculum.words,
        scopedWords,
        scopedSentences,
        weakWordIds: weakItems.filter((x) => x.type === "word").map((x) => x.rawId)
      });

      if (questions.length === 0) {
        toast({
          variant: "info",
          title: "Bu test için yeterli veri yok",
          description: "Başka bir test modu seçebilirsin."
        });
        return;
      }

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
    [scopedSentences, scopedWords, quizLength, register, toast, weakItems]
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

  const currentCard = mode === "session" ? queue[srsIdx] : undefined;

  useEffect(() => {
    if (mode !== "session" || !currentCard) return;
    if (!progress.settings.autoAudioSrs || currentCard.type !== "word") return;
    const key = `${srsIdx}:${currentCard.cardId}:${revealed ? "back" : "front"}`;
    if (lastSpokenCardKeyRef.current === key) return;
    if ((!currentCard.askReverse && !revealed) || (currentCard.askReverse && revealed)) {
      lastSpokenCardKeyRef.current = key;
      farscaActions.speak(currentCard.speakText || currentCard.front);
    }
  }, [mode, currentCard, srsIdx, revealed, progress.settings.autoAudioSrs]);

  useEffect(() => {
    if (mode !== "quiz" || !quiz || quiz.finished) return;
    const q = quiz.questions[quiz.index];
    if (!q || lastSpokenQuizIdxRef.current === quiz.index) return;
    if (
      (q.kind === "builder" && q.isDictation && !q.checked) ||
      (q.kind === "choice" && q.mode === "listening" && !quiz.answeredId)
    ) {
      lastSpokenQuizIdxRef.current = quiz.index;
      farscaActions.speak(q.speakText);
    }
  }, [mode, quiz]);

  const handleRate = useCallback(
    async (quality: Quality) => {
      if (!currentCard) return;
      const prevProgress = progress;
      const prevQueue = queue;
      setHistory((prev) => [...prev, { index: srsIdx, quality, prevProgress, prevQueue }]);
      await farscaActions.submitReview(currentCard.cardId, quality);

      const nextQueue = quality === 1 ? requeueCard(queue, srsIdx, currentCard) : queue;
      if (quality === 1) {
        setQueue(nextQueue);
      }

      if (srsIdx + 1 >= nextQueue.length) {
        setMode("lobby");
        setRevealed(false);
        toast({
          variant: "success",
          title: "Tekrar oturumu tamamlandı",
          description: `${nextQueue.length} kart değerlendirildi.`
        });
        return;
      }

      setSrsIdx((i) => i + 1);
      setRevealed(false);
      lastSpokenCardKeyRef.current = null;
    },
    [currentCard, progress, queue, srsIdx, toast]
  );

  const handleUndo = useCallback(async () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setQueue(prev.prevQueue);
    setSrsIdx(prev.index);
    setRevealed(false);
    lastSpokenCardKeyRef.current = null;
    await farscaActions.restoreProgress(prev.prevProgress);
  }, [history]);

  const handleBuilderCheck = useCallback(async () => {
    if (!quiz) return;
    const q = quiz.questions[quiz.index];
    if (!q || q.kind !== "builder" || q.checked || q.picked.length !== q.expectedTiles.length) return;
    const ok = isBuilderAnswerCorrect(q);
    if (!ok && q.cardId) {
      await farscaActions.recordMistake(q.cardId, 1);
    }
    farscaActions.speak(q.speakText);
    setQuiz((prev) => (prev ? applyBuilderCheck(prev, q, ok) : prev));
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
      setQuiz((prev) => (prev ? applyChoicePick(prev, q, optId, isCorrect) : prev));
    },
    [quiz]
  );

  const handleNextQuestion = useCallback(async () => {
    if (!quiz) return;
    if (quiz.index + 1 >= quiz.questions.length) {
      await farscaActions.recordStat("quiz");
      const finalScore = quiz.score;
      const total = quiz.questions.length;
      setQuiz(null);
      setMode("lobby");
      toast({
        variant: finalScore >= Math.ceil(total * 0.7) ? "success" : "info",
        title: "Test tamamlandı",
        description: `${finalScore} / ${total} doğru cevap.`
      });
    } else {
      setQuiz((prev) => (prev ? advanceQuiz(prev) : prev));
    }
  }, [quiz, toast]);

  const exitToLobby = useCallback(() => {
    setQuiz(null);
    setMode("lobby");
  }, []);

  const handlePopBuilderTile = useCallback(() => {
    setQuiz((prev) => (prev ? popPickedTile(prev) : prev));
  }, []);

  usePracticeKeyboard({
    mode,
    currentCard,
    revealed,
    showHint: true,
    canUndo: history.length > 0,
    quiz,
    onEscapeSession: exitToLobby,
    onEscapeQuiz: exitToLobby,
    onUndo: () => void handleUndo(),
    onReveal: () => setRevealed(true),
    onShowHint: () => undefined,
    onRate: (q) => void handleRate(q),
    onPopBuilderTile: handlePopBuilderTile,
    onBuilderCheck: () => void handleBuilderCheck(),
    onChoicePick: (id) => void handleChoicePick(id),
    onNextQuestion: () => void handleNextQuestion()
  });

  const deckTitle = useMemo(() => getDeckTitle(srsFilter, curriculum.lessons), [srsFilter, curriculumVersion]);
  const lessonDecks = useMemo(
    () =>
      buildLessonDecks(
        curriculum.lessons,
        allCards,
        (cardId) => isCardDue(progress, cardId),
        (cardId) => getCardStage(progress, cardId) !== "new"
      ),
    [allCards, progress, curriculumVersion]
  );
  const scopeOptions = useMemo(
    () => buildScopeOptions(curriculum.lessons, curriculum.words.length),
    [curriculumVersion]
  );

  // ==================== SRS SESSION ====================
  if (mode === "session" && currentCard) {
    const total = queue.length;
    const done = Math.min(srsIdx, total);
    const pct = total ? Math.round((done / total) * 100) : 100;
    const existingRec = progress.cards[currentCard.cardId];

    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <div className="fa-study-wrap">
          <SrsSessionBar
            deckTitle={deckTitle}
            canUndo={history.length > 0}
            total={total}
            srsIdx={srsIdx}
            pct={pct}
            onFinish={exitToLobby}
            onUndo={() => void handleUndo()}
          />

          <Flashcard
            card={currentCard}
            existingRec={existingRec}
            revealed={revealed}
            onReveal={() => setRevealed(true)}
            onRate={(q) => void handleRate(q)}
          />
        </div>
      </div>
    );
  }

  // ==================== INTERACTIVE QUIZ ====================
  if (mode === "quiz" && quiz) {
    const totalQ = quiz.questions.length;
    const pct = quizProgressPct(quiz);
    const q = quiz.questions[quiz.index];

    if (!q) {
      return (
        <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
          <FarscaPanel title="Bu mod için uygun soru bulunamadı">
            <Button variant="secondary" size="sm" onClick={exitToLobby}>
              Alıştırmalara Dön
            </Button>
          </FarscaPanel>
        </div>
      );
    }

    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        {q.kind === "builder" ? (
          <BuilderQuestionView
            quiz={quiz}
            question={q}
            totalQ={totalQ}
            pct={pct}
            onExit={exitToLobby}
            onRemoveTile={(idx) => setQuiz((prev) => (prev ? removePickedTile(prev, idx) : prev))}
            onPickTile={(tile) => setQuiz((prev) => (prev ? addPickedTile(prev, tile) : prev))}
            onClearTiles={() => setQuiz((prev) => (prev ? clearPickedTiles(prev) : prev))}
            onCheck={() => void handleBuilderCheck()}
            onNext={() => void handleNextQuestion()}
          />
        ) : (
          <ChoiceQuestionView
            quiz={quiz}
            question={q}
            totalQ={totalQ}
            pct={pct}
            onExit={exitToLobby}
            onPickOption={(id) => void handleChoicePick(id)}
            onNext={() => void handleNextQuestion()}
          />
        )}
      </div>
    );
  }

  // ==================== LOBBY ====================
  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <PracticeLobby
        tab={tab}
        onTabChange={setTab}
        srsDirection={srsDirection}
        onSrsDirectionChange={farscaActions.setSrsDirection}
        quizScope={quizScope}
        onQuizScopeChange={setQuizScope}
        scopeOptions={scopeOptions}
        quizLength={quizLength}
        onQuizLengthChange={setQuizLength}
        dueCount={dueCount}
        masteredCount={masteredCount}
        accuracy={accuracy}
        weakCount={weakItems.length}
        wordCount={curriculum.words.length}
        letterCount={curriculum.letters.length}
        allCardsCount={allCards.length}
        scopedWordsCount={scopedWords.length}
        lessonDecks={lessonDecks}
        onLaunchDeck={launchDeck}
        onStartQuiz={startQuiz}
      />
    </div>
  );
}
