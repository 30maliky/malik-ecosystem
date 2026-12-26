import type { StudyCard } from "../../types";

export type QuizMode =
  | "letterForms"
  | "letterJoin"
  | "builder"
  | "dictation"
  | "reading"
  | "listening"
  | "detective"
  | "weakness";

export const MODE_LABELS: Record<QuizMode, string> = {
  letterForms: "Harf Formu Tanıma (Başta · Ortada · Sonda)",
  letterJoin: "Birleşir mi · Birleşmez mi? (Altın 7)",
  builder: "Kelime & Cümle İnşa",
  dictation: "Dikte (Dinle & Harfleri Diz)",
  reading: "Okuma & Anlam Testi",
  listening: "Kulak Eğitimi (Dinle & Bul)",
  detective: "Harf Dedektifi",
  weakness: "Zayıf Nokta Antrenmanı"
};

export interface QueuedCard extends StudyCard {
  askReverse: boolean;
}

export interface BuilderTile {
  uid: string;
  text: string;
}

export interface BuilderQuestion {
  kind: "builder";
  isDictation?: boolean;
  subType: "word" | "sentence";
  cardId: string | null;
  promptTr: string;
  promptTranslit: string;
  targetText: string;
  speakText: string;
  expectedTiles: string[];
  bankTiles: BuilderTile[];
  picked: BuilderTile[];
  checked: boolean;
  isCorrect: boolean;
}

export interface ChoiceQuestion {
  kind: "choice";
  mode: QuizMode;
  cardId: string | null;
  promptFa: string;
  promptHint?: string;
  speakText: string;
  correctId: string;
  explanation: string;
  options: Array<{ id: string; label: string; isFa?: boolean }>;
}

export type QuizQuestion = BuilderQuestion | ChoiceQuestion;

export interface QuizResultItem {
  fa: string;
  translit: string;
  tr: string;
  speakText: string;
  isCorrect: boolean;
}

export interface ActiveQuiz {
  mode: QuizMode;
  questions: QuizQuestion[];
  index: number;
  score: number;
  answeredId: string | null;
  finished: boolean;
  endedEarly?: boolean;
  startedAt: number;
  endedAt?: number;
  results: QuizResultItem[];
}

export function formatDuration(ms: number): string {
  const secs = Math.max(1, Math.round(ms / 1000));
  if (secs < 60) return `${secs} sn`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return rem > 0 ? `${mins} dk ${rem} sn` : `${mins} dk`;
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}
