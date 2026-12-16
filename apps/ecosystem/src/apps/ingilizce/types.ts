import type { Sm2State } from "@malik/shared";

export type EngCefrLevel = "B1" | "B2" | "C1";

export type EngPos = "verb" | "noun" | "adj" | "adv" | "phrasal" | "idiom";

export type EngCategory =
  | "Akademik & Mühendislik"
  | "İş & İletişim"
  | "Phrasal Verbs"
  | "İleri Sıfat & Zarflar"
  | "Deyim & Kalıplar"
  | "Kişisel Listem";

export interface EngWord {
  id: string;
  en: string;
  ipa: string;
  pos: EngPos;
  cefr: EngCefrLevel;
  category: EngCategory;
  tr: string;
  example: string;
  /** Example sentence with target word replaced by ____ for Cloze drill */
  cloze: string;
  synonyms?: string[];
  note?: string;
  isCustom?: boolean;
}

export interface EngCardRecord extends Sm2State {
  correct: number;
  wrong: number;
}

export type EngMasteryStatus = "new" | "learning" | "due" | "mastered";

export interface EngProgress {
  version: 1;
  cards: Record<string, EngCardRecord>;
  customWords: EngWord[];
  stats: {
    totalReviews: number;
    totalCorrect: number;
    streakDays: number;
    lastActiveDate: string | null;
    todayReviews: number;
    dailyGoal: number;
  };
}
