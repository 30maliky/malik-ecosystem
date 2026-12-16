import { useSyncExternalStore } from "react";
import {
  computeNextSm2,
  isSm2Due,
  type Sm2Quality
} from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import { BUILTIN_ENG_WORDS } from "./data/vocabBank";
import type {
  EngCardRecord,
  EngMasteryStatus,
  EngProgress,
  EngWord
} from "./types";

const STORAGE_APP_ID = "ingilizce";
const STORAGE_KEY = "progress";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function defaultProgress(): EngProgress {
  return {
    version: 1,
    cards: {},
    customWords: [],
    stats: {
      totalReviews: 0,
      totalCorrect: 0,
      streakDays: 0,
      lastActiveDate: null,
      todayReviews: 0,
      dailyGoal: 20
    }
  };
}

function normalizeProgress(raw: Partial<EngProgress> | null | undefined): EngProgress {
  const base = defaultProgress();
  if (!raw) return base;
  const today = todayIso();
  const isSameDay = raw.stats?.lastActiveDate === today;
  return {
    version: 1,
    cards: raw.cards || {},
    customWords: Array.isArray(raw.customWords) ? raw.customWords : [],
    stats: {
      totalReviews: Number(raw.stats?.totalReviews) || 0,
      totalCorrect: Number(raw.stats?.totalCorrect) || 0,
      streakDays: Number(raw.stats?.streakDays) || 0,
      lastActiveDate: raw.stats?.lastActiveDate ?? null,
      todayReviews: isSameDay ? Number(raw.stats?.todayReviews) || 0 : 0,
      dailyGoal: Number(raw.stats?.dailyGoal) || 20
    }
  };
}

export interface EngStoreState {
  ready: boolean;
  progress: EngProgress;
}

let state: EngStoreState = {
  ready: false,
  progress: defaultProgress()
};

const listeners = new Set<() => void>();
let initStarted = false;

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<EngStoreState>) {
  state = { ...state, ...patch };
  emit();
}

async function persist(next: EngProgress): Promise<void> {
  try {
    await ecosystemServices.storage.write(STORAGE_APP_ID, STORAGE_KEY, next);
  } catch {
    // Non-fatal offline/cloud sync error
  }
}

export async function initEngStore(): Promise<void> {
  if (initStarted) return;
  initStarted = true;
  try {
    const saved = await ecosystemServices.storage.read<Partial<EngProgress>>(
      STORAGE_APP_ID,
      STORAGE_KEY
    );
    setState({ ready: true, progress: normalizeProgress(saved) });
  } catch {
    setState({ ready: true });
  }
}

export function getAllWords(progress: EngProgress): EngWord[] {
  return [...progress.customWords, ...BUILTIN_ENG_WORDS];
}

export function getWordMasteryStatus(
  wordId: string,
  progress: EngProgress,
  now = Date.now()
): EngMasteryStatus {
  const rec = progress.cards[wordId];
  if (!rec || rec.lastReviewedAt === null) return "new";
  if (rec.reps >= 3 && rec.intervalDays >= 6 && !isSm2Due(rec, now)) return "mastered";
  if (isSm2Due(rec, now)) return "due";
  return "learning";
}

function bumpDailyStats(stats: EngProgress["stats"], isCorrect: boolean): EngProgress["stats"] {
  const today = todayIso();
  let streakDays = stats.streakDays;
  let todayReviews = stats.lastActiveDate === today ? stats.todayReviews : 0;

  if (stats.lastActiveDate !== today) {
    if (stats.lastActiveDate) {
      const prev = new Date(stats.lastActiveDate);
      const cur = new Date(today);
      const diffDays = Math.round((cur.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000));
      streakDays = diffDays === 1 ? streakDays + 1 : 1;
    } else {
      streakDays = 1;
    }
  }

  return {
    ...stats,
    totalReviews: stats.totalReviews + 1,
    totalCorrect: stats.totalCorrect + (isCorrect ? 1 : 0),
    streakDays,
    lastActiveDate: today,
    todayReviews: todayReviews + 1
  };
}

export const engActions = {
  reviewCard(wordId: string, quality: Sm2Quality) {
    const cur = state.progress;
    const prev = cur.cards[wordId];
    const nextSm2 = computeNextSm2(prev, quality);
    const isCorrect = quality >= 2;
    const nextRecord: EngCardRecord = {
      ...nextSm2,
      correct: (prev?.correct ?? 0) + (isCorrect ? 1 : 0),
      wrong: (prev?.wrong ?? 0) + (isCorrect ? 0 : 1)
    };
    const next: EngProgress = {
      ...cur,
      cards: {
        ...cur.cards,
        [wordId]: nextRecord
      },
      stats: bumpDailyStats(cur.stats, isCorrect)
    };
    setState({ progress: next });
    void persist(next);
  },

  addCustomWord(word: Omit<EngWord, "id" | "isCustom">) {
    const cur = state.progress;
    const slug = word.en
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const id = `custom-${slug || "word"}-${Date.now().toString(36)}`;
    const newWord: EngWord = {
      ...word,
      id,
      isCustom: true
    };
    const next: EngProgress = {
      ...cur,
      customWords: [newWord, ...cur.customWords]
    };
    setState({ progress: next });
    void persist(next);
    return newWord;
  },

  deleteCustomWord(wordId: string) {
    const cur = state.progress;
    const nextCards = { ...cur.cards };
    delete nextCards[wordId];
    const next: EngProgress = {
      ...cur,
      cards: nextCards,
      customWords: cur.customWords.filter((w) => w.id !== wordId)
    };
    setState({ progress: next });
    void persist(next);
  },

  resetWordProgress(wordId: string) {
    const cur = state.progress;
    const nextCards = { ...cur.cards };
    delete nextCards[wordId];
    const next: EngProgress = { ...cur, cards: nextCards };
    setState({ progress: next });
    void persist(next);
  }
};

export function useEngStore(): EngStoreState {
  if (!initStarted) {
    void initEngStore();
  }
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}
