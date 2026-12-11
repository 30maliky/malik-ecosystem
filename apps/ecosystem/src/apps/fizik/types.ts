export interface FizikUnitMeta {
  id: string;
  number: number;
  title: string;
  description?: string;
  topicIds: string[];
}

export interface FizikIndex {
  course: string;
  activeTopicId?: string;
  updatedAt?: string;
  units: FizikUnitMeta[];
}

export type QuestionType = "kavram" | "grafik" | "hesaplama" | "yorum" | "tuzak" | "sinav";
export type QuestionDifficulty = "temel" | "orta" | "ileri";
export type QuestionStatus = "correct" | "wrong";

export interface FormulaVariable {
  symbol: string;
  meaning: string;
  unit?: string;
}

export interface FizikFormula {
  id: string;
  name: string;
  latex: string;
  meaning: string;
  variables?: FormulaVariable[];
  whenToUse?: string;
  topicId?: string;
}

export interface AnimationPredict {
  prompt: string;
  options: string[];
  correctIndex: number;
  revealNote: string;
}

export type MistakeTag = "fbd" | "law" | "sign" | "algebra" | "concept";

export type LessonBlock =
  | {
      id: string;
      type: "concept";
      title?: string;
      body: string;
    }
  | {
      id: string;
      type: "formula";
      title: string;
      latex: string;
      intuition?: string;
      variables?: FormulaVariable[];
    }
  | {
      id: string;
      type: "derivation";
      title: string;
      summary?: string;
      steps: Array<{ label: string; latex?: string; note?: string }>;
    }
  | {
      id: string;
      type: "analogy";
      title: string;
      body: string;
    }
  | {
      id: string;
      type: "compare";
      title: string;
      headers: [string, string, string];
      rows: Array<[string, string, string]>;
    }
  | {
      id: string;
      type: "steps";
      title: string;
      items: string[];
    }
  | {
      id: string;
      type: "checkpoint";
      prompt: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }
  | {
      id: string;
      type: "animation";
      title: string;
      caption?: string;
      file: string;
      height?: number;
      predict?: AnimationPredict;
    }
  | {
      id: string;
      type: "image";
      title: string;
      caption?: string;
      file: string;
    }
  | {
      id: string;
      type: "qa";
      question: string;
      answer: string;
      addedAt?: string;
    }
  | {
      id: string;
      type: "callout";
      tone: "info" | "warning" | "tip";
      title: string;
      body: string;
    };

export interface FizikQuestion {
  id: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  title?: string;
  prompt: string;
  options?: string[];
  correctOption?: number;
  answerText?: string;
  hints?: string[];
  solutionSteps: string[];
  mediaFile?: string;
  animationFile?: string;
  addedAt?: string;
}

export interface FizikSection {
  id: string;
  title: string;
  subtitle?: string;
  blocks: LessonBlock[];
}

export interface FizikTopic {
  id: string;
  unitId: string;
  title: string;
  subtitle?: string;
  summary: string;
  updatedAt?: string;
  glossary?: Array<{ symbol: string; label?: string; meaning: string; unit?: string }>;
  sections?: FizikSection[];
  blocks?: LessonBlock[];
  formulas?: FizikFormula[];
  questions?: FizikQuestion[];
}

export interface FormulaSrsRecord {
  reps: number;
  intervalDays: number;
  ease: number;
  dueAt: number;
}

export interface QuestionAttemptState {
  pickedOption?: number | null;
  gaveUp?: boolean;
  showSolution?: boolean;
  attempts?: number;
  updatedAt?: string;
}

export interface FizikProgress {
  version: 1;
  completedTopics: string[];
  questionStatus: Record<string, QuestionStatus>;
  questionAttempts?: Record<string, QuestionAttemptState>;
  checkpointAnswers?: Record<string, number>;
  poeAnswers?: Record<string, number>;
  formulaCards: Record<string, FormulaSrsRecord>;
  stats: {
    questionsSolved: number;
    questionsCorrect: number;
    formulaReviews: number;
  };
}
