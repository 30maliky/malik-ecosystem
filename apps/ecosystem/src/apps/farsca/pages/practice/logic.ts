import type { ProgressData, SrsDirection, StudyCard, Word } from "../../types";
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

export interface UndoEntry {
  index: number;
  quality: Quality;
  prevProgress: ProgressData;
  prevQueue: QueuedCard[];
}

const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const RECENT_FALLBACK_COUNT = 15;

// ---------------------------------------------------------------- Lobby

export function computeAccuracy(stats: { totalReviews: number; correctReviews: number }): number {
  return stats.totalReviews > 0 ? Math.round((stats.correctReviews / stats.totalReviews) * 100) : 100;
}

export function pickRecentItems<T extends { addedAt?: number }>(items: T[], now = Date.now()): T[] {
  const cutoff = now - RECENT_WINDOW_MS;
  const recent = items.filter((item) => typeof item.addedAt === "number" && item.addedAt >= cutoff);
  if (recent.length > 0) {
    return [...recent].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
  }
  return [...items]
    .sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
    .slice(0, RECENT_FALLBACK_COUNT);
}

/** Seçili kapsam yeterli öğe içeriyorsa onu, aksi halde tüm listeyi döndürür. */
export function pickScopedItems<T extends { addedAt?: number }>(
  items: T[],
  scope: string,
  minCount: number
): T[] {
  if (scope === "recent") {
    const subset = pickRecentItems(items);
    if (subset.length >= minCount) return subset;
  }
  return items;
}

export function buildScopeOptions(words: Word[]): Array<{ value: string; label: string }> {
  const recentCount = pickRecentItems(words).length;
  const options: Array<{ value: string; label: string }> = [
    {
      value: "all",
      label: words.length > 0 ? `Tüm Sözlük (${words.length} kelime)` : "Tüm Alfabe (32 harf)"
    }
  ];
  if (recentCount > 0 && recentCount < words.length) {
    options.push({
      value: "recent",
      label: `Son Eklediklerim (${recentCount} kelime)`
    });
  }
  return options;
}

// ---------------------------------------------------------------- SRS oturumu

export function getDeckTitle(filter: string): string {
  if (filter === "due") return "Tekrar Zamanı Gelenler";
  if (filter === "recent") return "Son Eklediklerim";
  if (filter === "weak") return "Zayıf Noktalarım";
  if (filter === "all") return "Tüm Kartlar";
  if (filter === "words") return "Sözlük Kelimeleri";
  if (filter === "letters") return "32 Harf Destesi";
  return "Deste";
}

export function filterDeckCards(
  cards: StudyCard[],
  filter: string,
  isDue: (cardId: string) => boolean,
  weakCardIds: ReadonlySet<string>
): StudyCard[] {
  if (filter === "due") return cards.filter((c) => isDue(c.cardId));
  if (filter === "recent") return pickRecentItems(cards.filter((c) => c.type === "word"));
  if (filter === "weak") return cards.filter((c) => weakCardIds.has(c.cardId));
  if (filter === "words") return cards.filter((c) => c.type === "word");
  if (filter === "letters") return cards.filter((c) => c.type === "letter");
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

// ---------------------------------------------------------------- Quiz geçişleri

function replaceCurrentQuestion(
  quiz: ActiveQuiz,
  question: BuilderQuestion | ChoiceQuestion
): ActiveQuiz["questions"] {
  const next = [...quiz.questions];
  next[quiz.index] = question;
  return next;
}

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

export function quizProgressPct(quiz: ActiveQuiz): number {
  const totalQ = quiz.questions.length;
  return totalQ ? Math.round(((quiz.finished ? totalQ : quiz.index) / totalQ) * 100) : 100;
}
