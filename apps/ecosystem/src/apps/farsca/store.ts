import { useSyncExternalStore } from "react";
import { computeNextSm2 } from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import curriculumRaw from "./data/curriculum.json";
import seedProgressRaw from "./data/seedProgress.json";
import { speakPersian } from "./audio";
import type {
  CardStage,
  CurriculumData,
  FarscaSettings,
  PersianVoice,
  ProgressData,
  RegisterMode,
  Sentence,
  SrsCardRecord,
  SrsDirection,
  StudyCard,
  Word
} from "./types";

export let curriculum: CurriculumData = curriculumRaw as unknown as CurriculumData;

const STORAGE_APP_ID = "farsca";
const STORAGE_PROGRESS_KEY = "progress";

export function defaultSettings(): FarscaSettings {
  return {
    defaultRegister: "formal",
    voice: "fa-IR-FaridNeural",
    speechRate: 1.0,
    autoAudioSrs: true,
    persianFontScale: "xlarge",
    readerShowTrDefault: true,
    updatedAt: 0
  };
}

export function defaultProgress(): ProgressData {
  return {
    version: 4,
    settings: defaultSettings(),
    cards: {},
    mistakes: {},
    stats: {
      totalReviews: 0,
      correctReviews: 0,
      quizzesCompleted: 0,
      speakingSessions: 0
    }
  };
}

function normalizeProgress(raw: Partial<ProgressData> | null | undefined): ProgressData {
  const base = defaultProgress();
  if (!raw) return base;
  return {
    version: 4,
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      voice:
        raw.settings?.voice === "fa-IR-DilaraNeural" || raw.settings?.voice === "fa-IR-FaridNeural"
          ? raw.settings.voice
          : base.settings.voice,
      defaultRegister: raw.settings?.defaultRegister === "spoken" ? "spoken" : "formal",
      persianFontScale:
        raw.settings?.persianFontScale === "normal" ||
        raw.settings?.persianFontScale === "large" ||
        raw.settings?.persianFontScale === "xlarge"
          ? raw.settings.persianFontScale
          : base.settings.persianFontScale
    },
    cards: raw.cards || {},
    mistakes: raw.mistakes || {},
    stats: {
      ...base.stats,
      ...(raw.stats || {})
    }
  };
}

export function applySm2(existing: SrsCardRecord | undefined, quality: 1 | 2 | 3 | 4): SrsCardRecord {
  return computeNextSm2(existing, quality);
}

export function previewIntervalLabel(existing: SrsCardRecord | undefined, quality: 1 | 2 | 3 | 4): string {
  if (quality === 1) return "10 dk";
  const reps = existing?.reps || 0;
  const interval = existing?.intervalDays || 0;
  const ease = existing?.ease || 2.5;
  if (reps === 0) return quality === 2 ? "12 saat" : quality === 3 ? "1 gün" : "3 gün";
  if (reps === 1) return quality === 2 ? "2 gün" : quality === 3 ? "4 gün" : "6 gün";
  const mult = quality === 2 ? 1.2 : quality === 3 ? ease : ease * 1.3;
  return `${Math.max(1, Math.round(interval * mult))} gün`;
}

export function getCardStage(progress: ProgressData, cardId: string): CardStage {
  const rec = progress.cards[cardId];
  if (!rec || rec.reps === 0) return "new";
  if (rec.reps === 1) return "learning";
  if (rec.intervalDays < 3) return "consolidating";
  return "mastered";
}

export function isCardDue(progress: ProgressData, cardId: string): boolean {
  const rec = progress.cards[cardId];
  return !rec || rec.dueAt <= Date.now();
}

export function getWordDisplay(w: Word, register: RegisterMode) {
  const isSpoken = register === "spoken";
  const fa = isSpoken && w.spokenFa ? w.spokenFa : w.fa;
  const translit = isSpoken && w.spokenTranslit ? w.spokenTranslit : w.translit;
  const differs = Boolean(w.spokenFa && (w.spokenFa !== w.fa || w.spokenTranslit !== w.translit));
  return { fa, translit, differs };
}

export function getSentenceDisplay(s: Sentence, register: RegisterMode) {
  const isSpoken = register === "spoken";
  const fa = isSpoken && s.spokenFa ? s.spokenFa : s.fa;
  const translit = isSpoken && s.spokenTranslit ? s.spokenTranslit : s.translit;
  return { fa, translit };
}

export function getAllStudyCards(register: RegisterMode): StudyCard[] {
  const wordCards: StudyCard[] = curriculum.words.map((w) => {
    const disp = getWordDisplay(w, register);
    return {
      cardId: `word:${w.id}`,
      rawId: w.id,
      type: "word",
      lessonId: w.lessonId,
      front: disp.fa,
      speakText: disp.fa,
      translit: disp.translit,
      altInfo: disp.differs
        ? register === "spoken"
          ? `Kitap Dili: ${w.fa} (${w.translit})`
          : `Konuşma Dili: ${w.spokenFa} (${w.spokenTranslit})`
        : null,
      meaning: w.tr,
      note: w.note,
      letters: w.letters,
      category: w.category
    };
  });

  const letterCards: StudyCard[] = curriculum.letters.map((l) => ({
    cardId: `letter:${l.id}`,
    rawId: l.id,
    type: "letter",
    lessonId: l.lessonId,
    front: l.altChar ? `${l.altChar} / ${l.char}` : l.char,
    speakText: l.examples?.[0] || l.char,
    translit: `${l.name} — [${l.sound}]`,
    altInfo: null,
    meaning: l.nonConnecting ? "Sonraki harfe birleşmez" : "İki yandan birleşir",
    note: l.tip,
    category: "Harf"
  }));

  return [...wordCards, ...letterCards];
}

export function getWeakItems(progress: ProgressData, register: RegisterMode) {
  const mistakes = progress.mistakes || {};
  const all = getAllStudyCards(register);
  return Object.entries(mistakes)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([cardId, count]) => {
      const card = all.find((c) => c.cardId === cardId);
      return card ? { ...card, mistakeCount: count } : null;
    })
    .filter((x): x is StudyCard & { mistakeCount: number } => Boolean(x));
}

export interface FarscaStoreState {
  ready: boolean;
  curriculumVersion: number;
  curriculumPath: string;
  progress: ProgressData;
  register: RegisterMode;
  selectedLessonId: string;
  selectedLetterId: string;
  selectedDialogueId: string;
  srsDirection: SrsDirection;
  pendingSrsDeck: string | null;
  pendingQuizMode: "weakness" | null;
}

const seedNormalized = normalizeProgress(seedProgressRaw as unknown as Partial<ProgressData>);

let storeState: FarscaStoreState = {
  ready: false,
  curriculumVersion: 0,
  curriculumPath: "",
  progress: seedNormalized,
  register: seedNormalized.settings.defaultRegister,
  selectedLessonId: curriculum.lessons[curriculum.lessons.length - 1]?.id || "ders-1",
  selectedLetterId: curriculum.letters[0]?.id || "elif",
  selectedDialogueId: curriculum.dialogues[0]?.id || "dlg-1",
  srsDirection: "fa-tr",
  pendingSrsDeck: null,
  pendingQuizMode: null
};

const listeners = new Set<() => void>();
let initStarted = false;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(patch: Partial<FarscaStoreState>) {
  storeState = { ...storeState, ...patch };
  emit();
}

async function persistProgress(next: ProgressData) {
  await ecosystemServices.storage.write(STORAGE_APP_ID, STORAGE_PROGRESS_KEY, next);
}

async function hydrateExternalCurriculum(): Promise<{ path: string; lessonCount: number }> {
  try {
    const res = await ecosystemServices.farsca.loadCurriculum(curriculumRaw);
    if (res.ok && res.data) {
      curriculum = res.data as CurriculumData;
      const latestLessonId = curriculum.lessons[curriculum.lessons.length - 1]?.id || "ders-1";
      setState({
        curriculumVersion: storeState.curriculumVersion + 1,
        curriculumPath: res.path,
        selectedLessonId: curriculum.lessons.some((l) => l.id === storeState.selectedLessonId)
          ? storeState.selectedLessonId
          : latestLessonId
      });
      return { path: res.path, lessonCount: curriculum.lessons.length };
    }
  } catch {
    // keep bundled curriculum fallback
  }
  return { path: storeState.curriculumPath, lessonCount: curriculum.lessons.length };
}

let farscaWatcherBound = false;

export async function ensureFarscaInitialized(): Promise<void> {
  if (!farscaWatcherBound) {
    farscaWatcherBound = true;
    ecosystemServices.farsca.onCurriculumChanged(() => {
      void hydrateExternalCurriculum();
    });
    window.addEventListener("malik:cloud-content-updated", (event) => {
      const detail = (event as CustomEvent<{ hub?: string }>).detail;
      if (detail?.hub === "farsca") {
        void hydrateExternalCurriculum();
      }
    });
    window.addEventListener("malik:cloud-data-updated", (event) => {
      const detail = (event as CustomEvent<{ appId?: string; key?: string }>).detail;
      if (detail?.appId !== STORAGE_APP_ID || detail?.key !== STORAGE_PROGRESS_KEY) return;
      void ecosystemServices.storage
        .read<ProgressData>(STORAGE_APP_ID, STORAGE_PROGRESS_KEY)
        .then((saved) => {
          if (!saved) return;
          const normalized = normalizeProgress(saved);
          setState({
            progress: normalized,
            register: normalized.settings.defaultRegister
          });
        });
    });
  }
  if (initStarted) return;
  initStarted = true;
  try {
    const [saved, savedContext] = await Promise.all([
      ecosystemServices.storage.read<ProgressData>(STORAGE_APP_ID, STORAGE_PROGRESS_KEY),
      ecosystemServices.db
        .getPref<{
          selectedLessonId?: string;
          selectedLetterId?: string;
          selectedDialogueId?: string;
        }>("farsca-last-context")
        .catch(() => null),
      hydrateExternalCurriculum()
    ]);
    const ctxPatch: Partial<FarscaStoreState> = {};
    if (savedContext?.selectedLessonId && curriculum.lessons.some((l) => l.id === savedContext.selectedLessonId)) {
      ctxPatch.selectedLessonId = savedContext.selectedLessonId;
    }
    if (savedContext?.selectedLetterId && curriculum.letters.some((l) => l.id === savedContext.selectedLetterId)) {
      ctxPatch.selectedLetterId = savedContext.selectedLetterId;
    }
    if (savedContext?.selectedDialogueId && curriculum.dialogues.some((d) => d.id === savedContext.selectedDialogueId)) {
      ctxPatch.selectedDialogueId = savedContext.selectedDialogueId;
    }
    if (saved) {
      const normalized = normalizeProgress(saved);
      setState({
        ready: true,
        progress: normalized,
        register: normalized.settings.defaultRegister,
        ...ctxPatch
      });
    } else {
      // First run inside Malik Ecosystem: migrate Malik's real progress.json into malik.db
      await persistProgress(seedNormalized);
      setState({
        ready: true,
        progress: seedNormalized,
        register: seedNormalized.settings.defaultRegister,
        ...ctxPatch
      });
    }
  } catch {
    setState({ ready: true });
  }
}

export function subscribeFarsca(listener: () => void): () => void {
  listeners.add(listener);
  void ensureFarscaInitialized();
  return () => {
    listeners.delete(listener);
  };
}

export function getFarscaSnapshot(): FarscaStoreState {
  return storeState;
}

export function useFarscaStore(): FarscaStoreState {
  return useSyncExternalStore(subscribeFarsca, getFarscaSnapshot, getFarscaSnapshot);
}

export const farscaActions = {
  setRegister(register: RegisterMode) {
    setState({ register });
    void farscaActions.updateSettings({ defaultRegister: register });
  },

  toggleRegister() {
    const next: RegisterMode = storeState.register === "spoken" ? "formal" : "spoken";
    setState({ register: next });
    void farscaActions.updateSettings({ defaultRegister: next });
  },

  setSelectedLesson(lessonId: string) {
    setState({ selectedLessonId: lessonId });
    void ecosystemServices.db.setPref("farsca-last-context", {
      selectedLessonId: lessonId,
      selectedLetterId: storeState.selectedLetterId,
      selectedDialogueId: storeState.selectedDialogueId
    });
  },

  setSelectedLetter(letterId: string) {
    setState({ selectedLetterId: letterId });
    void ecosystemServices.db.setPref("farsca-last-context", {
      selectedLessonId: storeState.selectedLessonId,
      selectedLetterId: letterId,
      selectedDialogueId: storeState.selectedDialogueId
    });
  },

  setSelectedDialogue(dialogueId: string) {
    setState({ selectedDialogueId: dialogueId });
    void ecosystemServices.db.setPref("farsca-last-context", {
      selectedLessonId: storeState.selectedLessonId,
      selectedLetterId: storeState.selectedLetterId,
      selectedDialogueId: dialogueId
    });
  },

  setSrsDirection(direction: SrsDirection) {
    setState({ srsDirection: direction });
  },

  queueSrsDeck(filter: string | null) {
    setState({ pendingSrsDeck: filter });
  },

  queueQuizMode(mode: "weakness" | null) {
    setState({ pendingQuizMode: mode });
  },

  speak(text: string, rateOverride?: number, voiceOverride?: PersianVoice) {
    const s = storeState.progress.settings;
    return speakPersian(text, {
      rate: rateOverride ?? s.speechRate ?? 1.0,
      voice: voiceOverride ?? s.voice ?? "fa-IR-FaridNeural"
    });
  },

  async updateSettings(partial: Partial<FarscaSettings>) {
    const nextSettings: FarscaSettings = {
      ...storeState.progress.settings,
      ...partial,
      updatedAt: Date.now()
    };
    const nextProgress: ProgressData = {
      ...storeState.progress,
      settings: nextSettings
    };
    setState({
      progress: nextProgress,
      ...(partial.defaultRegister ? { register: partial.defaultRegister } : {})
    });
    await persistProgress(nextProgress);
  },

  async submitReview(cardId: string, quality: 1 | 2 | 3 | 4) {
    const prev = storeState.progress;
    const nextCards = {
      ...prev.cards,
      [cardId]: applySm2(prev.cards[cardId], quality)
    };
    const nextMistakes = { ...prev.mistakes };
    if (quality >= 2) {
      const prevCount = nextMistakes[cardId] ?? 0;
      if (prevCount > 0) {
        const nextCount = prevCount - 1;
        if (nextCount <= 0) delete nextMistakes[cardId];
        else nextMistakes[cardId] = nextCount;
      }
    } else {
      nextMistakes[cardId] = (nextMistakes[cardId] ?? 0) + 1;
    }

    const nextProgress: ProgressData = {
      ...prev,
      cards: nextCards,
      mistakes: nextMistakes,
      stats: {
        ...prev.stats,
        totalReviews: prev.stats.totalReviews + 1,
        correctReviews: prev.stats.correctReviews + (quality >= 2 ? 1 : 0)
      }
    };
    setState({ progress: nextProgress });
    await persistProgress(nextProgress);
  },

  async recordMistake(itemId: string, delta = 1) {
    const prev = storeState.progress;
    const nextMistakes = { ...prev.mistakes };
    const nextVal = Math.max(0, (nextMistakes[itemId] || 0) + delta);
    if (nextVal === 0) delete nextMistakes[itemId];
    else nextMistakes[itemId] = nextVal;

    const nextProgress: ProgressData = {
      ...prev,
      mistakes: nextMistakes
    };
    setState({ progress: nextProgress });
    await persistProgress(nextProgress);
  },

  async recordStat(kind: "quiz" | "speaking") {
    const prev = storeState.progress;
    const nextProgress: ProgressData = {
      ...prev,
      stats: {
        ...prev.stats,
        quizzesCompleted: prev.stats.quizzesCompleted + (kind === "quiz" ? 1 : 0),
        speakingSessions: prev.stats.speakingSessions + (kind === "speaking" ? 1 : 0)
      }
    };
    setState({ progress: nextProgress });
    await persistProgress(nextProgress);
  },

  async prioritizeCard(cardId: string) {
    const prev = storeState.progress;
    const existing: SrsCardRecord = prev.cards[cardId] || {
      reps: 0,
      intervalDays: 0,
      ease: 2.5,
      lapses: 0,
      dueAt: Date.now(),
      lastReviewedAt: null
    };
    const nextProgress: ProgressData = {
      ...prev,
      cards: {
        ...prev.cards,
        [cardId]: { ...existing, dueAt: Date.now() - 1000 }
      }
    };
    setState({ progress: nextProgress });
    await persistProgress(nextProgress);
  },

  async clearMistakes() {
    const nextProgress: ProgressData = {
      ...storeState.progress,
      mistakes: {}
    };
    setState({ progress: nextProgress });
    await persistProgress(nextProgress);
  },

  async resetAllProgress() {
    const fresh = defaultProgress();
    fresh.settings = { ...storeState.progress.settings };
    setState({ progress: fresh });
    await persistProgress(fresh);
  },

  async restoreProgress(snapshot: ProgressData) {
    const normalized = normalizeProgress(snapshot);
    setState({
      progress: normalized,
      register: normalized.settings.defaultRegister
    });
    await persistProgress(normalized);
  },

  async importProgress(raw: Partial<ProgressData>) {
    const normalized = normalizeProgress(raw);
    setState({
      progress: normalized,
      register: normalized.settings.defaultRegister
    });
    await persistProgress(normalized);
  },

  async reloadCurriculum() {
    return hydrateExternalCurriculum();
  }
};
