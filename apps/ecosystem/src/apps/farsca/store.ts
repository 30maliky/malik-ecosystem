import { useSyncExternalStore } from "react";
import { computeNextSm2, defineVersionedSchema, sanitizeSm2State } from "@malik/shared";
import { idbWriteAppData } from "../../core/idbStorage";
import { ecosystemServices } from "../../core/services";
import { speakPersian } from "./audio";
import {
  EMPTY_CURRICULUM,
  FARSCA_CACHE_APP_ID,
  FARSCA_CACHE_KEY,
  isValidCurriculum,
  loadFarscaCurriculumAuto,
  refreshFarscaCurriculumFromCdn,
  saveFarscaCurriculum
} from "./curriculumLoader";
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

export let curriculum: CurriculumData = EMPTY_CURRICULUM;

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

const farscaProgressSchema = defineVersionedSchema<ProgressData & { schemaVersion?: number }>({
  currentVersion: 4,
  legacyVersionKey: "version",
  fallback: defaultProgress,
  parse(raw) {
    const base = defaultProgress();
    const obj = raw as Partial<ProgressData>;
    const cleanCards: Record<string, SrsCardRecord> = {};
    if (obj.cards && typeof obj.cards === "object") {
      for (const [cardId, rec] of Object.entries(obj.cards)) {
        if (!cardId || !rec || typeof rec !== "object") continue;
        cleanCards[cardId] = sanitizeSm2State(rec);
      }
    }
    return {
      version: 4,
      schemaVersion: 4,
      settings: {
        ...base.settings,
        ...(obj.settings || {}),
        voice:
          obj.settings?.voice === "fa-IR-DilaraNeural" || obj.settings?.voice === "fa-IR-FaridNeural"
            ? obj.settings.voice
            : base.settings.voice,
        defaultRegister: obj.settings?.defaultRegister === "spoken" ? "spoken" : "formal",
        persianFontScale:
          obj.settings?.persianFontScale === "normal" ||
          obj.settings?.persianFontScale === "large" ||
          obj.settings?.persianFontScale === "xlarge"
            ? obj.settings.persianFontScale
            : base.settings.persianFontScale
      },
      cards: cleanCards,
      mistakes: obj.mistakes && typeof obj.mistakes === "object" ? obj.mistakes : {},
      stats: {
        ...base.stats,
        ...(obj.stats || {})
      }
    };
  }
});

function normalizeProgress(raw: Partial<ProgressData> | null | undefined): ProgressData {
  return farscaProgressSchema.decode(raw);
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

  const letterCards: StudyCard[] = curriculum.letters.map((l) => {
    const ipaPart = l.ipa ? ` /${l.ipa}/` : "";
    const metaParts: string[] = [];
    if (l.groupLabel) metaParts.push(l.groupLabel);
    if (l.persianOnly) metaParts.push("Farsça'ya özgü");
    if (l.homophoneGroup) metaParts.push(`Eşsesli: ${l.homophoneGroup}`);
    return {
      cardId: `letter:${l.id}`,
      rawId: l.id,
      type: "letter",
      lessonId: l.lessonId,
      front: l.altChar ? `${l.altChar} / ${l.char}` : l.char,
      speakText: l.examples?.[0] || l.char,
      translit: `${l.name} — [${l.sound}]${ipaPart}`,
      altInfo: metaParts.length > 0 ? metaParts.join(" · ") : null,
      meaning: l.nonConnecting ? "Sonraki harfe birleşmez (2 form)" : "İki yandan birleşir (4 form)",
      note: l.joinNote ? `${l.tip} ${l.joinNote}` : l.tip,
      category: l.groupLabel || "Harf"
    };
  });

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

const initialProgress = defaultProgress();

let storeState: FarscaStoreState = {
  ready: false,
  curriculumVersion: 0,
  curriculumPath: "cloud/farsca/curriculum",
  progress: initialProgress,
  register: initialProgress.settings.defaultRegister,
  selectedLessonId: "ders-1",
  selectedLetterId: "elif",
  selectedDialogueId: "dlg-1",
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

function applyCurriculum(next: CurriculumData, sourcePath = "cloud/farsca/curriculum"): void {
  curriculum = next;
  const latestLessonId = next.lessons[next.lessons.length - 1]?.id || "ders-1";
  const firstLetterId = next.letters[0]?.id || "elif";
  const firstDialogueId = next.dialogues[0]?.id || "dlg-1";

  setState({
    curriculumVersion: storeState.curriculumVersion + 1,
    curriculumPath: sourcePath,
    selectedLessonId: next.lessons.some((l) => l.id === storeState.selectedLessonId)
      ? storeState.selectedLessonId
      : latestLessonId,
    selectedLetterId: next.letters.some((l) => l.id === storeState.selectedLetterId)
      ? storeState.selectedLetterId
      : firstLetterId,
    selectedDialogueId: next.dialogues.some((d) => d.id === storeState.selectedDialogueId)
      ? storeState.selectedDialogueId
      : firstDialogueId
  });
}

function buildUniqueWordId(translit: string, existing: Word[]): string {
  const base = translit
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const root = base || `word-${Date.now()}`;
  const used = new Set(existing.map((w) => w.id));
  if (!used.has(root)) return root;
  let suffix = 2;
  while (used.has(`${root}-${suffix}`)) {
    suffix += 1;
  }
  return `${root}-${suffix}`;
}

async function hydrateExternalCurriculum(): Promise<{ path: string; lessonCount: number }> {
  try {
    const loaded = await loadFarscaCurriculumAuto();
    applyCurriculum(loaded, "cloud/farsca/curriculum");
    return { path: "cloud/farsca/curriculum", lessonCount: loaded.lessons.length };
  } catch {
    return { path: storeState.curriculumPath, lessonCount: curriculum.lessons.length };
  }
}

let farscaWatcherBound = false;

export async function initFarscaStore(): Promise<void> {
  if (!farscaWatcherBound && typeof window !== "undefined") {
    farscaWatcherBound = true;
    window.addEventListener("malik:cloud-content-updated", (event) => {
      const detail = (event as CustomEvent<{ hub?: string; curriculum?: unknown }>).detail;
      if (detail?.hub === "farsca") {
        if (isValidCurriculum(detail.curriculum)) {
          void idbWriteAppData(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, detail.curriculum).catch(
            () => undefined
          );
          applyCurriculum(detail.curriculum, "cloud/farsca/curriculum");
        } else {
          void hydrateExternalCurriculum();
        }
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
      const fresh = defaultProgress();
      await persistProgress(fresh);
      setState({
        ready: true,
        progress: fresh,
        register: fresh.settings.defaultRegister,
        ...ctxPatch
      });
    }
  } catch {
    setState({ ready: true });
  }
}

export const ensureFarscaInitialized = initFarscaStore;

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
  },

  async addWord(input: {
    fa: string;
    translit: string;
    tr: string;
    lessonId: number;
    spokenFa?: string;
    spokenTranslit?: string;
    pos?: string;
  }): Promise<Word> {
    const fa = input.fa.trim();
    const translit = input.translit.trim();
    const tr = input.tr.trim();
    if (!fa || !translit || !tr) {
      throw new Error("Farsça, okunuş ve Türkçe anlam alanları zorunludur.");
    }

    const lessonNumber = Number.isFinite(input.lessonId) && input.lessonId > 0 ? Math.floor(input.lessonId) : 1;
    const lessonKey = `ders-${lessonNumber}`;
    const id = buildUniqueWordId(translit, curriculum.words);
    const letters = Array.from(fa.replace(/\s+/g, ""));

    const newWord: Word = {
      id,
      lessonId: lessonKey,
      fa,
      translit,
      spokenFa: input.spokenFa?.trim() || null,
      spokenTranslit: input.spokenTranslit?.trim() || null,
      tr,
      letters: letters.length > 0 ? letters : [fa],
      category: input.pos?.trim() || "Özel",
      note: ""
    };

    const nextLessons = curriculum.lessons.map((lesson) =>
      lesson.id === lessonKey && !lesson.wordIds.includes(id)
        ? { ...lesson, wordIds: [...lesson.wordIds, id] }
        : lesson
    );

    const nextCurriculum: CurriculumData = {
      ...curriculum,
      meta: {
        ...curriculum.meta,
        lastUpdated: new Date().toISOString().slice(0, 10)
      },
      lessons: nextLessons,
      words: [...curriculum.words, newWord]
    };

    const saved = await saveFarscaCurriculum(nextCurriculum);
    applyCurriculum(saved, "cloud/farsca/curriculum");
    return newWord;
  },

  async refreshCurriculum(): Promise<{ lessonCount: number; letterCount: number; wordCount: number }> {
    const refreshed = await refreshFarscaCurriculumFromCdn();
    applyCurriculum(refreshed, "cdn/farsca/curriculum");
    return {
      lessonCount: refreshed.lessons.length,
      letterCount: refreshed.letters.length,
      wordCount: refreshed.words.length
    };
  },

  async importCurriculum(data: unknown): Promise<{ lessonCount: number; wordCount: number }> {
    if (!isValidCurriculum(data)) {
      throw new Error("Geçersiz Farsça müfredat verisi.");
    }
    const saved = await saveFarscaCurriculum(data);
    applyCurriculum(saved, "import/farsca/curriculum");
    return {
      lessonCount: saved.lessons.length,
      wordCount: saved.words.length
    };
  },

  exportCurriculumJson(): string {
    return JSON.stringify(curriculum, null, 2);
  }
};
