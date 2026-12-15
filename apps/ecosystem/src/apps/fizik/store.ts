import { useSyncExternalStore } from "react";
import { computeNextSm2 } from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import { SEED_BUNDLE, SEED_INDEX, SEED_TOPICS } from "./seedData";
import type {
  FizikFormula,
  FizikIndex,
  FizikProgress,
  FizikSection,
  FizikTopic,
  FormulaSrsRecord,
  LessonBlock,
  QuestionAttemptState,
  QuestionStatus
} from "./types";

const STORAGE_APP_ID = "fizik";
const STORAGE_KEY = "progress";

function defaultProgress(): FizikProgress {
  return {
    version: 1,
    completedTopics: [],
    questionStatus: {},
    questionAttempts: {},
    checkpointAnswers: {},
    poeAnswers: {},
    formulaCards: {},
    stats: {
      questionsSolved: 0,
      questionsCorrect: 0,
      formulaReviews: 0
    }
  };
}

function normalizeProgress(raw: Partial<FizikProgress> | null | undefined): FizikProgress {
  const base = defaultProgress();
  if (!raw) return base;
  const normalizedStatus: Record<string, QuestionStatus> = {};
  for (const [k, v] of Object.entries((raw.questionStatus || {}) as Record<string, string>)) {
    if (v === "correct") normalizedStatus[k] = "correct";
    else if (v === "wrong" || v === "struggled") normalizedStatus[k] = "wrong";
  }
  return {
    version: 1,
    completedTopics: Array.isArray(raw.completedTopics) ? raw.completedTopics : [],
    questionStatus: normalizedStatus,
    questionAttempts: raw.questionAttempts || {},
    checkpointAnswers: raw.checkpointAnswers || {},
    poeAnswers: raw.poeAnswers || {},
    formulaCards: raw.formulaCards || {},
    stats: {
      ...base.stats,
      ...(raw.stats || {})
    }
  };
}

export function applyFormulaSm2(
  existing: FormulaSrsRecord | undefined,
  quality: 1 | 2 | 3 | 4
): FormulaSrsRecord {
  const next = computeNextSm2(existing, quality);
  return {
    reps: next.reps,
    intervalDays: next.intervalDays,
    ease: next.ease,
    dueAt: next.dueAt
  };
}

export interface FizikStoreState {
  ready: boolean;
  rootDir: string;
  revision: number;
  lastLiveUpdateAt: number | null;
  lastUpdatedFile: string;
  index: FizikIndex;
  topics: Record<string, FizikTopic>;
  selectedTopicId: string;
  focusMode: boolean;
  progress: FizikProgress;
}

let state: FizikStoreState = {
  ready: false,
  rootDir: "",
  revision: 0,
  lastLiveUpdateAt: null,
  lastUpdatedFile: "",
  index: SEED_INDEX,
  topics: SEED_TOPICS,
  selectedTopicId: SEED_INDEX.activeTopicId || "egik-atis",
  focusMode: false,
  progress: defaultProgress()
};

const listeners = new Set<() => void>();
let initStarted = false;
let watcherBound = false;

function emit() {
  for (const l of listeners) l();
}

function setState(patch: Partial<FizikStoreState>) {
  state = { ...state, ...patch };
  emit();
}

async function persistProgress(next: FizikProgress) {
  await ecosystemServices.storage.write(STORAGE_APP_ID, STORAGE_KEY, next);
}

async function loadFromDisk(isLiveReload = false, changedFile = ""): Promise<void> {
  try {
    const res = await ecosystemServices.fizik.loadWorkspace(SEED_BUNDLE);
    const nextIndex = (res.index as FizikIndex | null) || SEED_INDEX;
    const nextTopics = (res.topics as Record<string, FizikTopic>) || SEED_TOPICS;
    const topicIds = Object.keys(nextTopics);

    let nextSelected = state.selectedTopicId;
    if (isLiveReload && nextIndex.activeTopicId && nextTopics[nextIndex.activeTopicId]) {
      nextSelected = nextIndex.activeTopicId;
    } else if (!nextTopics[nextSelected]) {
      nextSelected = nextIndex.activeTopicId || topicIds[0] || "egik-atis";
    }

    setState({
      rootDir: res.rootDir || state.rootDir,
      index: nextIndex,
      topics: nextTopics,
      selectedTopicId: nextSelected,
      revision: state.revision + 1,
      ...(isLiveReload ? { lastLiveUpdateAt: Date.now(), lastUpdatedFile: changedFile } : {})
    });
  } catch {
    // keep current state
  }
}

export async function ensureFizikInitialized(): Promise<void> {
  if (!watcherBound) {
    watcherBound = true;
    ecosystemServices.fizik.onChanged((payload) => {
      void loadFromDisk(true, payload.file);
    });
    window.addEventListener("malik:cloud-data-updated", (event) => {
      const detail = (event as CustomEvent<{ appId?: string; key?: string }>).detail;
      if (detail?.appId !== STORAGE_APP_ID || detail?.key !== STORAGE_KEY) return;
      void ecosystemServices.storage
        .read<FizikProgress>(STORAGE_APP_ID, STORAGE_KEY)
        .then((saved) => {
          setState({
            progress: normalizeProgress(saved)
          });
        });
    });
    window.addEventListener("malik:cloud-content-updated", (event) => {
      const detail = (event as CustomEvent<{ hub?: string }>).detail;
      if (detail?.hub === "fizik") {
        void loadFromDisk(true, "firebase/content/fizik");
      }
    });
  }
  if (initStarted) return;
  initStarted = true;
  try {
    const [saved, lastTopicId] = await Promise.all([
      ecosystemServices.storage.read<FizikProgress>(STORAGE_APP_ID, STORAGE_KEY),
      ecosystemServices.db.getPref<string>("fizik-last-topic").catch(() => null),
      loadFromDisk(false)
    ]);
    setState({
      ready: true,
      progress: normalizeProgress(saved),
      ...(lastTopicId && state.topics[lastTopicId] ? { selectedTopicId: lastTopicId } : {})
    });
  } catch {
    setState({ ready: true });
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  void ensureFizikInitialized();
  return () => {
    listeners.delete(listener);
  };
}

export function useFizikStore(): FizikStoreState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function getAllFormulas(topics: Record<string, FizikTopic>): Array<FizikFormula & { topicId: string; topicTitle: string }> {
  const list: Array<FizikFormula & { topicId: string; topicTitle: string }> = [];
  for (const t of Object.values(topics)) {
    for (const f of t.formulas || []) {
      list.push({ ...f, topicId: t.id, topicTitle: t.title });
    }
  }
  return list;
}

/**
 * Returns all indexed units plus a fallback "Diğer Konular" group for any topic
 * file present in `topics/` that wasn't listed in `index.json` yet.
 */
export function getGroupedUnits(index: FizikIndex, topics: Record<string, FizikTopic>) {
  const listed = new Set<string>();
  const groups = index.units.map((u) => {
    const validIds = u.topicIds.filter((id) => Boolean(topics[id]));
    for (const id of validIds) listed.add(id);
    return { ...u, topicIds: validIds };
  });

  const orphanIds = Object.keys(topics).filter((id) => !listed.has(id));
  if (orphanIds.length > 0) {
    groups.push({
      id: "__orphans__",
      number: groups.length + 1,
      title: "Diğer Konular",
      topicIds: orphanIds
    });
  }
  return groups;
}

/**
 * Returns structured sections for a topic.
 * Supports modern `topic.sections[]` directly and falls back cleanly for legacy flat `topic.blocks[]`.
 */
export function getTopicSections(topic?: FizikTopic): FizikSection[] {
  if (!topic) return [];
  if (Array.isArray(topic.sections) && topic.sections.length > 0) {
    return topic.sections;
  }
  const flat = Array.isArray(topic.blocks) ? topic.blocks : [];
  if (flat.length === 0) return [];
  return [
    {
      id: "sec-main",
      title: topic.title,
      blocks: flat
    }
  ];
}

export function getTopicAllBlocks(topic?: FizikTopic): LessonBlock[] {
  if (!topic) return [];
  if (Array.isArray(topic.sections) && topic.sections.length > 0) {
    return topic.sections.flatMap((s) => s.blocks || []);
  }
  return Array.isArray(topic.blocks) ? topic.blocks : [];
}

/**
 * Automatic topic completion: a topic is completed when it has at least one question
 * and every question in that topic has been answered correctly.
 */
export function isTopicCompleted(topic: FizikTopic | undefined, progress: FizikProgress): boolean {
  if (!topic) return false;
  const qs = topic.questions || [];
  if (qs.length === 0) return false;
  return qs.every((q) => progress.questionStatus[q.id] === "correct");
}

export const fizikActions = {
  selectTopic(topicId: string) {
    setState({ selectedTopicId: topicId });
    void ecosystemServices.db.setPref("fizik-last-topic", topicId);
  },

  async reloadWorkspace() {
    await loadFromDisk(true, "manual");
  },

  async openWorkspaceFolder() {
    await ecosystemServices.fizik.openFolder();
  },

  async recordQuestionResult(questionId: string, status: QuestionStatus) {
    const prev = state.progress;
    const already = prev.questionStatus[questionId];
    const next: FizikProgress = {
      ...prev,
      questionStatus: { ...prev.questionStatus, [questionId]: status },
      stats: {
        ...prev.stats,
        questionsSolved: prev.stats.questionsSolved + (already ? 0 : 1),
        questionsCorrect:
          prev.stats.questionsCorrect +
          (status === "correct" && already !== "correct" ? 1 : status !== "correct" && already === "correct" ? -1 : 0)
      }
    };
    setState({ progress: next });
    await persistProgress(next);
  },

  async saveQuestionAttempt(
    questionId: string,
    patch: Partial<QuestionAttemptState>,
    incrementAttempt = false
  ) {
    const prev = state.progress;
    const current = prev.questionAttempts?.[questionId] || {};
    const nextAttempt: QuestionAttemptState = {
      ...current,
      ...patch,
      attempts: (current.attempts || 0) + (incrementAttempt ? 1 : 0),
      updatedAt: new Date().toISOString()
    };
    const next: FizikProgress = {
      ...prev,
      questionAttempts: {
        ...(prev.questionAttempts || {}),
        [questionId]: nextAttempt
      }
    };
    setState({ progress: next });
    await persistProgress(next);
  },

  async submitQuestionAnswer(
    questionId: string,
    patch: Partial<QuestionAttemptState>,
    status?: QuestionStatus
  ) {
    const prev = state.progress;
    const current = prev.questionAttempts?.[questionId] || {};
    const nextAttempt: QuestionAttemptState = {
      ...current,
      ...patch,
      attempts: (current.attempts || 0) + 1,
      updatedAt: new Date().toISOString()
    };
    const already = prev.questionStatus[questionId];
    const next: FizikProgress = {
      ...prev,
      questionAttempts: {
        ...(prev.questionAttempts || {}),
        [questionId]: nextAttempt
      },
      ...(status
        ? {
            questionStatus: { ...prev.questionStatus, [questionId]: status },
            stats: {
              ...prev.stats,
              questionsSolved: prev.stats.questionsSolved + (already ? 0 : 1),
              questionsCorrect:
                prev.stats.questionsCorrect +
                (status === "correct" && already !== "correct"
                  ? 1
                  : status !== "correct" && already === "correct"
                    ? -1
                    : 0)
            }
          }
        : {})
    };
    setState({ progress: next });
    await persistProgress(next);
  },

  async clearQuestionAttempt(questionId: string) {
    const prev = state.progress;
    const current = prev.questionAttempts?.[questionId];
    if (!current) return;
    const nextAttempts = { ...(prev.questionAttempts || {}) };
    nextAttempts[questionId] = {
      ...current,
      pickedOption: null,
      gaveUp: false,
      showSolution: false
    };
    const next: FizikProgress = { ...prev, questionAttempts: nextAttempts };
    setState({ progress: next });
    await persistProgress(next);
  },

  async recordCheckpoint(blockId: string, optionIndex: number | null) {
    const prev = state.progress;
    const nextMap = { ...(prev.checkpointAnswers || {}) };
    if (optionIndex === null) delete nextMap[blockId];
    else nextMap[blockId] = optionIndex;
    const next: FizikProgress = { ...prev, checkpointAnswers: nextMap };
    setState({ progress: next });
    await persistProgress(next);
  },

  async recordPoe(blockId: string, optionIndex: number | null) {
    const prev = state.progress;
    const nextMap = { ...(prev.poeAnswers || {}) };
    if (optionIndex === null) delete nextMap[blockId];
    else nextMap[blockId] = optionIndex;
    const next: FizikProgress = { ...prev, poeAnswers: nextMap };
    setState({ progress: next });
    await persistProgress(next);
  },

  async reviewFormula(formulaId: string, quality: 1 | 2 | 3 | 4) {
    const prev = state.progress;
    const next: FizikProgress = {
      ...prev,
      formulaCards: {
        ...prev.formulaCards,
        [formulaId]: applyFormulaSm2(prev.formulaCards[formulaId], quality)
      },
      stats: {
        ...prev.stats,
        formulaReviews: prev.stats.formulaReviews + 1
      }
    };
    setState({ progress: next });
    await persistProgress(next);
  },

  async resetAllProgress() {
    const fresh = defaultProgress();
    setState({ progress: fresh });
    await persistProgress(fresh);
  }
};
