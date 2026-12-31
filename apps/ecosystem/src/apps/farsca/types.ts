export type RegisterMode = "formal" | "spoken";
export type PersianVoice = "fa-IR-DilaraNeural" | "fa-IR-FaridNeural";
export type PersianFontScale = "normal" | "large" | "xlarge";
export type CardStage = "new" | "learning" | "consolidating" | "mastered";
export type SrsDirection = "fa-tr" | "tr-fa" | "mixed";
export type CefrLevel = "A1" | "A2" | "B1" | "B2";

export interface CurriculumMeta {
  title: string;
  subtitle: string;
  version: string;
  lastUpdated: string;
  totalAlphabetCount: number;
}

export interface GrammarNote {
  title: string;
  body: string;
}

export interface Lesson {
  id: string;
  number: number;
  title: string;
  date: string;
  relatedLessons?: string[];
  summary: string;
  grammarNotes: GrammarNote[];
  letterIds: string[];
  wordIds: string[];
}

export interface LetterForms {
  isolated: string;
  initial: string;
  medial: string;
  final: string;
}

export interface Letter {
  id: string;
  lessonId: string;
  char: string;
  altChar?: string | null;
  name: string;
  sound: string;
  ipa?: string;
  nonConnecting: boolean;
  persianOnly?: boolean;
  groupId?: string;
  groupLabel?: string;
  homophoneGroup?: string | null;
  joinNote?: string;
  forms: LetterForms;
  tip: string;
  examples?: string[];
}

export interface UpcomingLetter {
  char: string;
  name: string;
  sound: string;
}

export interface WordExample {
  fa: string;
  spokenFa?: string | null;
  translit: string;
  tr: string;
}

export interface Word {
  id: string;
  /** Optional: words are independent of lessons in the v2 lexicon architecture. */
  lessonId?: string | null;
  fa: string;
  translit: string;
  spokenFa?: string | null;
  spokenTranslit?: string | null;
  tr: string;
  letters: string[];
  category: string;
  pos?: string;
  level?: CefrLevel;
  tags?: string[];
  example?: WordExample | null;
  note: string;
  addedAt?: number;
  source?: "ai" | "manual";
}

export interface Sentence {
  id: string;
  lessonId?: string | null;
  fa: string;
  translit: string;
  spokenFa?: string | null;
  spokenTranslit?: string | null;
  tr: string;
  tokens: string[];
}

export interface DialogueWordRef {
  surface: string;
  wordId: string;
}

export interface DialogueLine {
  speaker: string;
  fa: string;
  spokenFa?: string | null;
  translit: string;
  tr: string;
  wordRefs: DialogueWordRef[];
}

export interface Dialogue {
  id: string;
  lessonId?: string | null;
  title: string;
  level: string;
  description?: string;
  lines: DialogueLine[];
  addedAt?: number;
  source?: "ai" | "cloud";
}

export interface VerbForm {
  pronounFa: string;
  pronounTr: string;
  fa: string;
  translit: string;
  spokenFa: string;
  spokenTranslit: string;
  exampleFa: string;
  exampleTr: string;
}

export interface VerbTense {
  label: string;
  forms: VerbForm[];
}

export interface Verb {
  id: string;
  lessonId?: string | null;
  infinitiveFa: string;
  infinitiveTranslit: string;
  meaning: string;
  presentStem: string;
  pastStem: string;
  note: string;
  tenses: {
    present: VerbTense;
    past: VerbTense;
  };
  source?: "ai" | "cloud";
}

export interface CurriculumData {
  meta: CurriculumMeta;
  lessons: Lesson[];
  letters: Letter[];
  upcomingLetters: UpcomingLetter[];
  words: Word[];
  sentences: Sentence[];
  dialogues: Dialogue[];
  verbs: Verb[];
}

export interface FarscaSettings {
  defaultRegister: RegisterMode;
  voice: PersianVoice;
  speechRate: number;
  autoAudioSrs: boolean;
  persianFontScale: PersianFontScale;
  readerShowTrDefault: boolean;
  updatedAt: number;
}

export interface SrsCardRecord {
  reps: number;
  intervalDays: number;
  ease: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt: number | null;
}

export interface ProgressStats {
  totalReviews: number;
  correctReviews: number;
  quizzesCompleted: number;
  speakingSessions: number;
}

export interface ProgressData {
  version: number;
  settings: FarscaSettings;
  cards: Record<string, SrsCardRecord>;
  mistakes: Record<string, number>;
  stats: ProgressStats;
}

export interface StudyCard {
  cardId: string;
  rawId: string;
  type: "word" | "letter";
  lessonId?: string | null;
  front: string;
  speakText: string;
  translit: string;
  altInfo: string | null;
  meaning: string;
  note: string;
  letters?: string[];
  category: string;
  addedAt?: number;
}

export interface PersonalLexiconData {
  version: number;
  words: Word[];
  dialogues: Dialogue[];
  verbs?: Verb[];
  updatedAt: number;
}
