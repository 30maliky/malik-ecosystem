import { useSyncExternalStore } from "react";
import { ecosystemServices } from "../../core/services";
import { ALL_AERO_QUESTIONS, ALL_AERO_SECTIONS } from "./data/units";
import type { AeroProgress, AeroQuestionStatus } from "./types";

const STORAGE_APP_ID = "aero101";
const STORAGE_KEY = "progress";
const LAST_SECTION_PREF = "aero101-last-section";

function defaultProgress(): AeroProgress {
  return {
    version: 1,
    completedSections: [],
    checkpointAnswers: {},
    questionAnswers: {},
    questionStatus: {},
    stats: {
      questionsSolved: 0,
      questionsCorrect: 0
    }
  };
}

function normalizeProgress(raw: Partial<AeroProgress> | null | undefined): AeroProgress {
  const base = defaultProgress();
  if (!raw) return base;

  const statusMap: Record<string, AeroQuestionStatus> = {};
  for (const [k, v] of Object.entries((raw.questionStatus || {}) as Record<string, string>)) {
    if (v === "correct" || v === "wrong") statusMap[k] = v;
  }

  return {
    version: 1,
    completedSections: Array.isArray(raw.completedSections) ? raw.completedSections : [],
    checkpointAnswers: raw.checkpointAnswers || {},
    questionAnswers: raw.questionAnswers || {},
    questionStatus: statusMap,
    stats: {
      questionsSolved: Number(raw.stats?.questionsSolved) || 0,
      questionsCorrect: Number(raw.stats?.questionsCorrect) || 0
    }
  };
}

export interface AeroStoreState {
  ready: boolean;
  activeSectionId: string;
  progress: AeroProgress;
}

const DEFAULT_SECTION_ID = ALL_AERO_SECTIONS[0]?.id ?? "classification-piston";

let state: AeroStoreState = {
  ready: false,
  activeSectionId: DEFAULT_SECTION_ID,
  progress: defaultProgress()
};

const listeners = new Set<() => void>();
let initStarted = false;

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<AeroStoreState>) {
  state = { ...state, ...patch };
  emit();
}

async function persistProgress(next: AeroProgress): Promise<void> {
  try {
    await ecosystemServices.storage.write(STORAGE_APP_ID, STORAGE_KEY, next);
  } catch {
    // Cloud/local storage error is non-fatal for UI responsiveness
  }
}

export async function initAeroStore(): Promise<void> {
  if (initStarted) return;
  initStarted = true;

  try {
    const [savedProgress, savedSection] = await Promise.all([
      ecosystemServices.storage.read<Partial<AeroProgress>>(STORAGE_APP_ID, STORAGE_KEY),
      ecosystemServices.db.getPref<string>(LAST_SECTION_PREF)
    ]);

    const validSection =
      savedSection && ALL_AERO_SECTIONS.some((s) => s.id === savedSection)
        ? savedSection
        : DEFAULT_SECTION_ID;

    setState({
      ready: true,
      activeSectionId: validSection,
      progress: normalizeProgress(savedProgress)
    });
  } catch {
    setState({ ready: true });
  }
}

export const aeroActions = {
  setActiveSection(sectionId: string) {
    if (!ALL_AERO_SECTIONS.some((s) => s.id === sectionId)) return;
    if (state.activeSectionId !== sectionId) {
      setState({ activeSectionId: sectionId });
    }
    void ecosystemServices.db.setPref(LAST_SECTION_PREF, sectionId);
  },

  toggleSectionCompleted(sectionId: string) {
    const cur = state.progress;
    const exists = cur.completedSections.includes(sectionId);
    const completedSections = exists
      ? cur.completedSections.filter((id) => id !== sectionId)
      : [...cur.completedSections, sectionId];
    const next: AeroProgress = { ...cur, completedSections };
    setState({ progress: next });
    void persistProgress(next);
  },

  markSectionCompleted(sectionId: string) {
    const cur = state.progress;
    if (cur.completedSections.includes(sectionId)) return;
    const next: AeroProgress = {
      ...cur,
      completedSections: [...cur.completedSections, sectionId]
    };
    setState({ progress: next });
    void persistProgress(next);
  },

  answerCheckpoint(checkpointId: string, optionIndex: number) {
    const cur = state.progress;
    const next: AeroProgress = {
      ...cur,
      checkpointAnswers: {
        ...cur.checkpointAnswers,
        [checkpointId]: optionIndex
      }
    };
    setState({ progress: next });
    void persistProgress(next);
  },

  answerQuestion(questionId: string, optionIndex: number) {
    const question = ALL_AERO_QUESTIONS.find((q) => q.id === questionId);
    if (!question) return;

    const cur = state.progress;
    const isCorrect = optionIndex === question.correctIndex;
    const wasAnswered = questionId in cur.questionStatus;
    const wasCorrect = cur.questionStatus[questionId] === "correct";

    const nextStatus: Record<string, AeroQuestionStatus> = {
      ...cur.questionStatus,
      [questionId]: isCorrect ? "correct" : "wrong"
    };

    const nextSolved = wasAnswered ? cur.stats.questionsSolved : cur.stats.questionsSolved + 1;
    let nextCorrect = cur.stats.questionsCorrect;
    if (!wasAnswered && isCorrect) nextCorrect += 1;
    else if (wasAnswered && !wasCorrect && isCorrect) nextCorrect += 1;
    else if (wasAnswered && wasCorrect && !isCorrect) nextCorrect = Math.max(0, nextCorrect - 1);

    const next: AeroProgress = {
      ...cur,
      questionAnswers: {
        ...cur.questionAnswers,
        [questionId]: optionIndex
      },
      questionStatus: nextStatus,
      stats: {
        questionsSolved: nextSolved,
        questionsCorrect: nextCorrect
      }
    };

    setState({ progress: next });
    void persistProgress(next);
  },

  resetQuestion(questionId: string) {
    const cur = state.progress;
    const nextAnswers = { ...cur.questionAnswers };
    delete nextAnswers[questionId];
    const nextStatus = { ...cur.questionStatus };
    const wasCorrect = nextStatus[questionId] === "correct";
    const wasAnswered = questionId in nextStatus;
    delete nextStatus[questionId];

    const next: AeroProgress = {
      ...cur,
      questionAnswers: nextAnswers,
      questionStatus: nextStatus,
      stats: {
        questionsSolved: wasAnswered ? Math.max(0, cur.stats.questionsSolved - 1) : cur.stats.questionsSolved,
        questionsCorrect: wasCorrect ? Math.max(0, cur.stats.questionsCorrect - 1) : cur.stats.questionsCorrect
      }
    };
    setState({ progress: next });
    void persistProgress(next);
  },

  resetAllProgress() {
    const next = defaultProgress();
    setState({ progress: next });
    void persistProgress(next);
  }
};

export function getSectionQuestionStats(sectionId: string, progress: AeroProgress) {
  const qs = ALL_AERO_QUESTIONS.filter((q) => q.sectionId === sectionId);
  const solved = qs.filter((q) => q.id in progress.questionStatus).length;
  const correct = qs.filter((q) => progress.questionStatus[q.id] === "correct").length;
  return { total: qs.length, solved, correct };
}

export function isSectionCompleted(sectionId: string, progress: AeroProgress): boolean {
  const { total, solved } = getSectionQuestionStats(sectionId, progress);
  return total > 0 && solved >= total;
}

export function useAeroStore(): AeroStoreState {
  if (!initStarted) {
    void initAeroStore();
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
