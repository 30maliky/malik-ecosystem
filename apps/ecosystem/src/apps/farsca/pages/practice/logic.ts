import type { Lesson, ProgressData, SrsDirection, StudyCard } from "../../types";
import {
  shuffle,
  type ActiveQuiz,
  type BuilderQuestion,
  type BuilderTile,
  type ChoiceQuestion,
  type QueuedCard,
  type QuizResultItem
} from "./types";

/**
 * Pratik sayfasının saf (React'ten bağımsız) mantığı.
 * Deste süzme, kuyruk oluşturma, özet metrikleri ve quiz durum geçişleri burada yaşar.
 */

export type Quality = 1 | 2 | 3 | 4;
export type SessionStats = Record<Quality, number>;

export interface ReviewLogEntry {
  card: QueuedCard;
  quality: Quality;
}

export interface UndoEntry {
  index: number;
  quality: Quality;
  prevProgress: ProgressData;
  prevQueue: QueuedCard[];
}

export const RING_RADIUS = 23;

export function emptySessionStats(): SessionStats {
  return { 1: 0, 2: 0, 3: 0, 4: 0 };
}

// ---------------------------------------------------------------- Lobby

export function computeAccuracy(stats: { totalReviews: number; correctReviews: number }): number {
  return stats.totalReviews > 0 ? Math.round((stats.correctReviews / stats.totalReviews) * 100) : 100;
}

export function lessonIdFromScope(scope: string): string | null {
  return scope.startsWith("lesson:") ? scope.replace("lesson:", "") : null;
}

/** Seçili ders yeterli öğe içeriyorsa onu, aksi halde tüm listeyi döndürür. */
export function pickScopedItems<T extends { lessonId?: string | null }>(
  items: T[],
  scope: string,
  minCount: number
): T[] {
  const lid = lessonIdFromScope(scope);
  if (lid !== null) {
    const subset = items.filter((item) => item.lessonId === lid);
    if (subset.length >= minCount) return subset;
  }
  return items;
}

export function buildScopeOptions(
  lessons: Lesson[],
  wordCount: number
): Array<{ value: string; label: string }> {
  return [
    {
      value: "all",
      label: wordCount > 0 ? `Tüm İçerik (${wordCount} kelime)` : "Tüm Alfabe (32 harf)"
    },
    ...lessons
      .slice()
      .reverse()
      .map((l) => ({
        value: `lesson:${l.id}`,
        label: `Ders ${l.number}: ${l.title.slice(0, 26)} (${l.wordIds.length > 0 ? `${l.wordIds.length} kelime` : `${l.letterIds.length} harf`})`
      }))
  ];
}

export interface LessonDeck extends Lesson {
  total: number;
  due: number;
  pct: number;
}

export function buildLessonDecks(
  lessons: Lesson[],
  cards: StudyCard[],
  isDue: (cardId: string) => boolean,
  isStudied: (cardId: string) => boolean
): LessonDeck[] {
  return lessons.map((l) => {
    const lCards = cards.filter((c) => c.lessonId === l.id);
    const due = lCards.filter((c) => isDue(c.cardId)).length;
    const studied = lCards.filter((c) => isStudied(c.cardId)).length;
    const pct = lCards.length ? Math.round((studied / lCards.length) * 100) : 0;
    return { ...l, total: lCards.length, due, pct };
  });
}

// ---------------------------------------------------------------- SRS oturumu

export function getDeckTitle(filter: string, lessons: Lesson[]): string {
  if (filter === "due") return "Tekrar Zamanı Gelenler";
  if (filter === "weak") return "Zayıf Noktalarım";
  if (filter === "all") return "Tüm Kartlar";
  if (filter === "words") return "Sadece Kelimeler";
  if (filter === "letters") return "Sadece Harfler";
  const lid = lessonIdFromScope(filter);
  if (lid !== null) {
    const l = lessons.find((x) => x.id === lid);
    return l ? `Ders ${l.number}: ${l.title}` : "Ders";
  }
  return "Deste";
}

export function filterDeckCards(
  cards: StudyCard[],
  filter: string,
  isDue: (cardId: string) => boolean,
  weakCardIds: ReadonlySet<string>
): StudyCard[] {
  if (filter === "due") return cards.filter((c) => isDue(c.cardId));
  if (filter === "weak") return cards.filter((c) => weakCardIds.has(c.cardId));
  if (filter === "words") return cards.filter((c) => c.type === "word");
  if (filter === "letters") return cards.filter((c) => c.type === "letter");
  const lid = lessonIdFromScope(filter);
  if (lid !== null) return cards.filter((c) => c.lessonId === lid);
  return cards;
}

export function buildQueuedCards(
  cards: StudyCard[],
  direction: SrsDirection,
  random: () => number = Math.random,
  shuffleFn: <T>(arr: T[]) => T[] = shuffle
): QueuedCard[] {
  return shuffleFn(cards).map((c) => ({
    ...c,
    askReverse:
      c.type === "word" && (direction === "tr-fa" || (direction === "mixed" && random() < 0.5))
  }));
}

/** "Tekrar" (1) puanlı kartı kuyrukta 3 kart sonrasına geri ekler. */
export function requeueCard(queue: QueuedCard[], index: number, card: QueuedCard): QueuedCard[] {
  const copy = [...queue];
  copy.splice(Math.min(index + 3, copy.length), 0, card);
  return copy;
}

export function sessionSummaryMetrics(stats: SessionStats) {
  const totalRated = stats[1] + stats[2] + stats[3] + stats[4];
  const correctRated = stats[2] + stats[3] + stats[4];
  const accuracy = totalRated > 0 ? Math.round((correctRated / totalRated) * 100) : 0;
  return { totalRated, correctRated, accuracy };
}

export function sortReviewLog(log: ReviewLogEntry[]): ReviewLogEntry[] {
  return [...log].sort((a, b) => a.quality - b.quality);
}

// ---------------------------------------------------------------- Halka (ring)

export function ringGeometry(pct: number, radius: number = RING_RADIUS) {
  const circumference = 2 * Math.PI * radius;
  return { radius, circumference, offset: circumference - (pct / 100) * circumference };
}

export function ringFillModifier(pct: number, hasData: boolean): string {
  if (pct >= 75) return " is-ok";
  if (pct < 50 && hasData) return " is-danger";
  return "";
}

// ---------------------------------------------------------------- Quiz geçişleri

function replaceCurrentQuestion(
  quiz: ActiveQuiz,
  question: BuilderQuestion | ChoiceQuestion
): ActiveQuiz["questions"] {
  const next = [...quiz.questions];
  next[quiz.index] = question;
  return next;
}

/** Geçerli soru bir builder sorusuysa `update` ile günceller. */
export function updateCurrentBuilder(
  quiz: ActiveQuiz,
  update: (question: BuilderQuestion) => BuilderQuestion
): ActiveQuiz {
  const cur = quiz.questions[quiz.index] as BuilderQuestion;
  return { ...quiz, questions: replaceCurrentQuestion(quiz, update(cur)) };
}

export function popPickedTile(quiz: ActiveQuiz): ActiveQuiz {
  return updateCurrentBuilder(quiz, (cur) => ({ ...cur, picked: cur.picked.slice(0, -1) }));
}

export function removePickedTile(quiz: ActiveQuiz, position: number): ActiveQuiz {
  return updateCurrentBuilder(quiz, (cur) => ({
    ...cur,
    picked: cur.picked.filter((_, i) => i !== position)
  }));
}

export function addPickedTile(quiz: ActiveQuiz, tile: BuilderTile): ActiveQuiz {
  return updateCurrentBuilder(quiz, (cur) => ({ ...cur, picked: [...cur.picked, tile] }));
}

export function clearPickedTiles(quiz: ActiveQuiz): ActiveQuiz {
  return updateCurrentBuilder(quiz, (cur) => ({ ...cur, picked: [] }));
}

export function isBuilderAnswerCorrect(q: BuilderQuestion): boolean {
  return q.picked.map((t) => t.text).join("|") === q.expectedTiles.join("|");
}

export function applyBuilderCheck(quiz: ActiveQuiz, q: BuilderQuestion, ok: boolean): ActiveQuiz {
  const result: QuizResultItem = {
    fa: q.targetText,
    translit: q.promptTranslit,
    tr: q.promptTr,
    speakText: q.speakText,
    isCorrect: ok
  };
  return {
    ...quiz,
    questions: replaceCurrentQuestion(quiz, { ...q, checked: true, isCorrect: ok }),
    score: quiz.score + (ok ? 1 : 0),
    results: [...quiz.results, result]
  };
}

export function applyChoicePick(
  quiz: ActiveQuiz,
  q: ChoiceQuestion,
  optionId: string,
  isCorrect: boolean
): ActiveQuiz {
  const correctOpt = q.options.find((o) => o.id === q.correctId);
  return {
    ...quiz,
    answeredId: optionId,
    score: quiz.score + (isCorrect ? 1 : 0),
    results: [
      ...quiz.results,
      {
        fa: q.promptFa,
        translit: q.promptHint || "",
        tr: correctOpt?.label || q.explanation,
        speakText: q.speakText,
        isCorrect
      }
    ]
  };
}

export function advanceQuiz(quiz: ActiveQuiz): ActiveQuiz {
  return { ...quiz, index: quiz.index + 1, answeredId: null };
}

export function finishQuiz(quiz: ActiveQuiz, now: number): ActiveQuiz {
  return { ...quiz, finished: true, endedAt: now };
}

export function endQuizEarly(quiz: ActiveQuiz, now: number): ActiveQuiz {
  return { ...quiz, finished: true, endedEarly: true, endedAt: now };
}

export function quizSummaryMetrics(quiz: ActiveQuiz) {
  const totalQ = quiz.questions.length;
  const answeredCount = quiz.results.length;
  const wrongCount = Math.max(0, answeredCount - quiz.score);
  const skippedCount = Math.max(0, totalQ - answeredCount);
  const scorePct = answeredCount > 0 ? Math.round((quiz.score / answeredCount) * 100) : 0;
  const sortedResults = [...quiz.results].sort((a, b) => Number(a.isCorrect) - Number(b.isCorrect));
  return { totalQ, answeredCount, wrongCount, skippedCount, scorePct, sortedResults };
}

export function quizProgressPct(quiz: ActiveQuiz): number {
  const totalQ = quiz.questions.length;
  return totalQ ? Math.round(((quiz.finished ? totalQ : quiz.index) / totalQ) * 100) : 100;
}

export function percentOf(part: number, total: number): number {
  return total ? Math.round((part / total) * 100) : 0;
}
