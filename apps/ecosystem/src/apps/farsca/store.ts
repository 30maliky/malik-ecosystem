import { useSyncExternalStore } from "react";
import { computeNextSm2, defineVersionedSchema, formatSm2Interval, sanitizeSm2State } from "@malik/shared";
import { idbWriteCache } from "../../core/idbStorage";
import { ecosystemServices } from "../../core/services";
import { speakPersian } from "./audio";
import {
  EMPTY_CURRICULUM,
  FARSCA_CACHE_APP_ID,
  FARSCA_CACHE_KEY,
  isValidCurriculum,
  loadFarscaCurriculumAuto,
  refreshFarscaCurriculumFromCdn
} from "./curriculumLoader";
import type {
  CardStage,
  CefrLevel,
  CurriculumData,
  Dialogue,
  FarscaSettings,
  PersianVoice,
  PersonalLexiconData,
  ProgressData,
  RegisterMode,
  Sentence,
  SrsCardRecord,
  SrsDirection,
  StudyCard,
  Verb,
  Word,
  WordExample
} from "./types";

export let curriculum: CurriculumData = EMPTY_CURRICULUM;

const STORAGE_APP_ID = "farsca";
const STORAGE_PROGRESS_KEY = "progress";
const STORAGE_LEXICON_KEY = "lexicon";

let baseCurriculum: CurriculumData = EMPTY_CURRICULUM;
let personalLexicon: PersonalLexiconData = {
  version: 1,
  words: [],
  dialogues: [],
  verbs: [],
  updatedAt: 0
};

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

export function defaultLexicon(): PersonalLexiconData {
  return {
    version: 1,
    words: [],
    dialogues: [],
    verbs: [],
    updatedAt: 0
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

function normalizeLexicon(raw: Partial<PersonalLexiconData> | null | undefined): PersonalLexiconData {
  if (!raw || typeof raw !== "object") return defaultLexicon();
  const words = Array.isArray(raw.words)
    ? raw.words.filter((w): w is Word => Boolean(w && typeof w.id === "string" && typeof w.fa === "string"))
    : [];
  const dialogues = Array.isArray(raw.dialogues)
    ? raw.dialogues.filter((d): d is Dialogue =>
        Boolean(d && typeof d.id === "string" && typeof d.title === "string" && Array.isArray(d.lines))
      )
    : [];
  const verbs = Array.isArray(raw.verbs)
    ? raw.verbs.filter((v): v is Verb =>
        Boolean(v && typeof v.id === "string" && typeof v.infinitiveFa === "string" && v.tenses?.present)
      )
    : [];
  return {
    version: 1,
    words,
    dialogues,
    verbs,
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : 0
  };
}

/**
 * Extracts Persian letter sequence from a Persian word, stripping whitespace, ZWNJ, and diacritics.
 */
export function extractPersianLetters(fa: string): string[] {
  const cleaned = fa
    .replace(/[\s\u200c\u200d\u064b-\u065f\u0670.,!?؟،؛:«»()"'-]/g, "")
    .trim();
  const chars = Array.from(cleaned);
  return chars.length > 0 ? chars : [fa.trim()].filter(Boolean);
}

function buildDerivedSentences(words: Word[]): Sentence[] {
  const out: Sentence[] = [];
  const seen = new Set<string>();

  for (const w of words) {
    const ex = w.example;
    if (!ex || !ex.fa?.trim() || !ex.tr?.trim()) continue;
    const key = ex.fa.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `ex-${w.id}`,
      fa: ex.fa.trim(),
      spokenFa: ex.spokenFa?.trim() || null,
      translit: ex.translit?.trim() || "",
      spokenTranslit: null,
      tr: ex.tr.trim(),
      tokens: ex.fa.trim().split(/\s+/).filter(Boolean)
    });
  }

  return out;
}

function rebuildActiveCurriculum(): CurriculumData {
  // Words come strictly from the user's personal lexicon (zero pre-seeded static words).
  // Dialogues combine personal AI-generated dialogues (newest first) + cloud-added dialogues.
  const personalDialogueIds = new Set(personalLexicon.dialogues.map((d) => d.id));
  const cloudDialogues = baseCurriculum.dialogues
    .filter((d) => !personalDialogueIds.has(d.id))
    .map((d) => ({ ...d, source: d.source ?? ("cloud" as const) }));

  const mergedDialogues: Dialogue[] = [
    ...personalLexicon.dialogues.map((d) => ({ ...d, source: d.source ?? ("ai" as const) })),
    ...cloudDialogues
  ];

  // Verb Machine & Speaking Studio are strictly bound to the user's current Vocab words.
  const vocabFaSet = new Set(personalLexicon.words.map((w) => w.fa.trim()));
  const boundVerbs: Verb[] = (personalLexicon.verbs ?? [])
    .filter((v) => vocabFaSet.has(v.infinitiveFa.trim()))
    .map((v) => ({ ...v, source: v.source ?? ("ai" as const) }));

  const mergedWords = [...personalLexicon.words];
  const derivedSentences = buildDerivedSentences(mergedWords);

  return {
    meta: baseCurriculum.meta,
    lessons: [],
    letters: baseCurriculum.letters,
    upcomingLetters: baseCurriculum.upcomingLetters,
    words: mergedWords,
    sentences: derivedSentences,
    dialogues: mergedDialogues,
    verbs: boundVerbs
  };
}

export function applySm2(existing: SrsCardRecord | undefined, quality: 1 | 2 | 3 | 4): SrsCardRecord {
  return computeNextSm2(existing, quality);
}

export function previewIntervalLabel(existing: SrsCardRecord | undefined, quality: 1 | 2 | 3 | 4): string {
  if (quality === 1) return "10 dk";
  const next = computeNextSm2(existing, quality);
  return formatSm2Interval(next.intervalDays);
}

export function getCardStage(progress: ProgressData, cardId: string): CardStage {
  const rec = progress.cards[cardId];
  if (!rec || rec.reps === 0) return "new";
  if (rec.reps === 1) return "learning";
  if (rec.reps < 3 || rec.intervalDays < 14) return "consolidating";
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
      category: w.category,
      addedAt: w.addedAt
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
  selectedLetterId: "elif",
  selectedDialogueId: "",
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

async function persistLexicon(next: PersonalLexiconData) {
  await ecosystemServices.storage.write(STORAGE_APP_ID, STORAGE_LEXICON_KEY, next);
}

function syncActiveCurriculum(sourcePath?: string): void {
  curriculum = rebuildActiveCurriculum();
  const firstLetterId = curriculum.letters[0]?.id || "elif";
  const firstDialogueId = curriculum.dialogues[0]?.id || "";

  setState({
    curriculumVersion: storeState.curriculumVersion + 1,
    ...(sourcePath ? { curriculumPath: sourcePath } : {}),
    selectedLetterId: curriculum.letters.some((l) => l.id === storeState.selectedLetterId)
      ? storeState.selectedLetterId
      : firstLetterId,
    selectedDialogueId: curriculum.dialogues.some((d) => d.id === storeState.selectedDialogueId)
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

function buildUniqueDialogueId(title: string, existing: Dialogue[]): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const root = base ? `ai-${base}` : `ai-dlg-${Date.now()}`;
  const used = new Set(existing.map((d) => d.id));
  if (!used.has(root)) return root;
  let suffix = 2;
  while (used.has(`${root}-${suffix}`)) {
    suffix += 1;
  }
  return `${root}-${suffix}`;
}

async function hydrateExternalCurriculum(): Promise<{ path: string; letterCount: number; verbCount: number }> {
  try {
    const loaded = await loadFarscaCurriculumAuto();
    baseCurriculum = loaded;
    syncActiveCurriculum("cloud/farsca/curriculum");
    return {
      path: "cloud/farsca/curriculum",
      letterCount: loaded.letters.length,
      verbCount: loaded.verbs.length
    };
  } catch {
    return {
      path: storeState.curriculumPath,
      letterCount: curriculum.letters.length,
      verbCount: curriculum.verbs.length
    };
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
          void idbWriteCache(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, detail.curriculum).catch(
            () => undefined
          );
          baseCurriculum = detail.curriculum;
          syncActiveCurriculum("cloud/farsca/curriculum");
        } else {
          void hydrateExternalCurriculum();
        }
      }
    });
    window.addEventListener("malik:cloud-data-updated", (event) => {
      const detail = (event as CustomEvent<{ appId?: string; key?: string }>).detail;
      if (detail?.appId !== STORAGE_APP_ID) return;
      if (detail.key === STORAGE_PROGRESS_KEY) {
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
      } else if (detail.key === STORAGE_LEXICON_KEY) {
        void ecosystemServices.storage
          .read<PersonalLexiconData>(STORAGE_APP_ID, STORAGE_LEXICON_KEY)
          .then((saved) => {
            if (!saved) return;
            personalLexicon = normalizeLexicon(saved);
            syncActiveCurriculum();
          });
      }
    });
  }
  if (initStarted) return;
  initStarted = true;
  try {
    const [savedProgress, savedLexicon, savedContext] = await Promise.all([
      ecosystemServices.storage.read<ProgressData>(STORAGE_APP_ID, STORAGE_PROGRESS_KEY),
      ecosystemServices.storage.read<PersonalLexiconData>(STORAGE_APP_ID, STORAGE_LEXICON_KEY),
      ecosystemServices.db
        .getPref<{
          selectedLetterId?: string;
          selectedDialogueId?: string;
        }>("farsca-last-context")
        .catch(() => null),
      hydrateExternalCurriculum()
    ]);

    personalLexicon = normalizeLexicon(savedLexicon);
    curriculum = rebuildActiveCurriculum();

    const ctxPatch: Partial<FarscaStoreState> = {};
    if (savedContext?.selectedLetterId && curriculum.letters.some((l) => l.id === savedContext.selectedLetterId)) {
      ctxPatch.selectedLetterId = savedContext.selectedLetterId;
    }
    if (
      savedContext?.selectedDialogueId &&
      curriculum.dialogues.some((d) => d.id === savedContext.selectedDialogueId)
    ) {
      ctxPatch.selectedDialogueId = savedContext.selectedDialogueId;
    } else if (curriculum.dialogues[0]?.id) {
      ctxPatch.selectedDialogueId = curriculum.dialogues[0].id;
    }

    if (savedProgress) {
      const normalized = normalizeProgress(savedProgress);
      setState({
        ready: true,
        curriculumVersion: storeState.curriculumVersion + 1,
        progress: normalized,
        register: normalized.settings.defaultRegister,
        ...ctxPatch
      });
    } else {
      const fresh = defaultProgress();
      await persistProgress(fresh);
      setState({
        ready: true,
        curriculumVersion: storeState.curriculumVersion + 1,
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

export interface NewWordInput {
  fa: string;
  translit: string;
  tr: string;
  spokenFa?: string | null;
  spokenTranslit?: string | null;
  category?: string;
  pos?: string;
  level?: CefrLevel;
  tags?: string[];
  example?: WordExample | null;
  note?: string;
  letters?: string[];
  source?: "ai" | "manual";
}

let lastToggleSpeakText = "";
let lastToggleWasSlow = false;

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

  setSelectedLetter(letterId: string) {
    setState({ selectedLetterId: letterId });
    void ecosystemServices.db.setPref("farsca-last-context", {
      selectedLetterId: letterId,
      selectedDialogueId: storeState.selectedDialogueId
    });
  },

  setSelectedDialogue(dialogueId: string) {
    setState({ selectedDialogueId: dialogueId });
    void ecosystemServices.db.setPref("farsca-last-context", {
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

  /**
   * Alternates normal speed and slow (0.75x) playback for consecutive clicks on the same text.
   * Clicking a new text always starts at normal speed.
   */
  speakToggle(
    text: string,
    voiceOverride?: PersianVoice,
    onProgress?: (ratio: number) => void
  ) {
    const normalized = text.trim();
    const useSlow = normalized === lastToggleSpeakText && !lastToggleWasSlow;
    lastToggleSpeakText = normalized;
    lastToggleWasSlow = useSlow;
    const s = storeState.progress.settings;
    const normalRate = s.speechRate ?? 1.0;
    const rate = useSlow ? Math.min(0.75, normalRate * 0.75) : normalRate;
    return speakPersian(text, {
      rate,
      voice: voiceOverride ?? s.voice ?? "fa-IR-FaridNeural",
      onProgress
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

  async addWords(inputs: NewWordInput[]): Promise<{ added: Word[]; skipped: number }> {
    const now = Date.now();
    const existingList = [...personalLexicon.words];
    const existingFaSet = new Set(existingList.map((w) => w.fa.trim()));
    const added: Word[] = [];
    let skipped = 0;

    for (const input of inputs) {
      const fa = input.fa.trim();
      const translit = input.translit.trim();
      const tr = input.tr.trim();
      if (!fa || !translit || !tr) {
        skipped += 1;
        continue;
      }
      if (existingFaSet.has(fa)) {
        skipped += 1;
        continue;
      }
      const id = buildUniqueWordId(translit, existingList);
      const letters =
        Array.isArray(input.letters) && input.letters.length > 0
          ? input.letters
          : extractPersianLetters(fa);
      const word: Word = {
        id,
        fa,
        translit,
        spokenFa: input.spokenFa?.trim() || null,
        spokenTranslit: input.spokenTranslit?.trim() || null,
        tr,
        letters,
        category: input.category?.trim() || "Genel",
        pos: input.pos?.trim() || undefined,
        level: input.level,
        tags: Array.isArray(input.tags) ? input.tags.filter(Boolean) : undefined,
        example: input.example ?? null,
        note: input.note?.trim() || "",
        addedAt: now + added.length,
        source: input.source ?? "ai"
      };
      existingList.push(word);
      existingFaSet.add(fa);
      added.push(word);
    }

    if (added.length > 0) {
      personalLexicon = {
        ...personalLexicon,
        words: existingList,
        updatedAt: Date.now()
      };
      syncActiveCurriculum();
      await persistLexicon(personalLexicon);
    }

    return { added, skipped };
  },

  async updateWord(wordId: string, patch: Partial<NewWordInput>): Promise<Word | null> {
    const idx = personalLexicon.words.findIndex((w) => w.id === wordId);
    if (idx === -1) return null;
    const prev = personalLexicon.words[idx]!;
    const nextFa = patch.fa?.trim() || prev.fa;
    const updated: Word = {
      ...prev,
      fa: nextFa,
      translit: patch.translit?.trim() || prev.translit,
      tr: patch.tr?.trim() || prev.tr,
      spokenFa: patch.spokenFa !== undefined ? patch.spokenFa?.trim() || null : prev.spokenFa,
      spokenTranslit:
        patch.spokenTranslit !== undefined ? patch.spokenTranslit?.trim() || null : prev.spokenTranslit,
      category: patch.category?.trim() || prev.category,
      pos: patch.pos !== undefined ? patch.pos?.trim() || undefined : prev.pos,
      level: patch.level !== undefined ? patch.level : prev.level,
      tags: patch.tags !== undefined ? patch.tags : prev.tags,
      example: patch.example !== undefined ? patch.example : prev.example,
      note: patch.note !== undefined ? patch.note.trim() : prev.note,
      letters:
        patch.letters && patch.letters.length > 0
          ? patch.letters
          : patch.fa
            ? extractPersianLetters(nextFa)
            : prev.letters
    };

    const nextWords = [...personalLexicon.words];
    nextWords[idx] = updated;
    personalLexicon = {
      ...personalLexicon,
      words: nextWords,
      updatedAt: Date.now()
    };
    await persistLexicon(personalLexicon);
    syncActiveCurriculum();
    return updated;
  },

  async deleteWord(wordId: string): Promise<boolean> {
    const targetWord = personalLexicon.words.find((w) => w.id === wordId);
    if (!targetWord) return false;
    const nextWords = personalLexicon.words.filter((w) => w.id !== wordId);
    const targetFa = targetWord.fa.trim();
    const nextVerbs = (personalLexicon.verbs ?? []).filter(
      (v) => v.infinitiveFa.trim() !== targetFa
    );
    personalLexicon = {
      ...personalLexicon,
      words: nextWords,
      verbs: nextVerbs,
      updatedAt: Date.now()
    };
    syncActiveCurriculum();
    await persistLexicon(personalLexicon);

    const cardKey = `word:${wordId}`;
    if (cardKey in storeState.progress.cards || cardKey in storeState.progress.mistakes) {
      const nextCards = { ...storeState.progress.cards };
      const nextMistakes = { ...storeState.progress.mistakes };
      delete nextCards[cardKey];
      delete nextMistakes[cardKey];
      const nextProgress: ProgressData = {
        ...storeState.progress,
        cards: nextCards,
        mistakes: nextMistakes
      };
      setState({ progress: nextProgress });
      await persistProgress(nextProgress);
    }

    syncActiveCurriculum();
    return true;
  },

  async addDialogue(input: Omit<Dialogue, "id"> & { id?: string }): Promise<Dialogue> {
    const id = input.id?.trim() || buildUniqueDialogueId(input.title, curriculum.dialogues);
    const dialogue: Dialogue = {
      ...input,
      id,
      addedAt: Date.now(),
      source: input.source ?? "ai"
    };
    personalLexicon = {
      ...personalLexicon,
      dialogues: [dialogue, ...personalLexicon.dialogues.filter((d) => d.id !== id)],
      updatedAt: Date.now()
    };
    await persistLexicon(personalLexicon);
    syncActiveCurriculum();
    farscaActions.setSelectedDialogue(dialogue.id);
    return dialogue;
  },

  async deleteDialogue(dialogueId: string): Promise<boolean> {
    const nextDialogues = personalLexicon.dialogues.filter((d) => d.id !== dialogueId);
    if (nextDialogues.length === personalLexicon.dialogues.length) return false;
    personalLexicon = {
      ...personalLexicon,
      dialogues: nextDialogues,
      updatedAt: Date.now()
    };
    await persistLexicon(personalLexicon);
    syncActiveCurriculum();
    return true;
  },

  async addVerb(input: Omit<Verb, "id"> & { id?: string }): Promise<Verb> {
    const cleanInf = input.infinitiveFa.trim();
    const existingSame = curriculum.verbs.find((v) => v.infinitiveFa.trim() === cleanInf);
    if (existingSame) {
      return existingSame;
    }
    const base = input.infinitiveTranslit
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const existingIds = new Set(curriculum.verbs.map((v) => v.id));
    let id = input.id?.trim() || (base ? `ai-${base}` : `ai-verb-${Date.now()}`);
    if (existingIds.has(id)) {
      let n = 2;
      while (existingIds.has(`${id}-${n}`)) n += 1;
      id = `${id}-${n}`;
    }
    const verb: Verb = { ...input, id, source: input.source ?? "ai" };
    const currentVerbs = personalLexicon.verbs ?? [];
    personalLexicon = {
      ...personalLexicon,
      verbs: [verb, ...currentVerbs.filter((v) => v.id !== id && v.infinitiveFa.trim() !== cleanInf)],
      updatedAt: Date.now()
    };
    syncActiveCurriculum();
    await persistLexicon(personalLexicon);
    return verb;
  },

  async deleteVerb(verbId: string): Promise<boolean> {
    const currentVerbs = personalLexicon.verbs ?? [];
    const nextVerbs = currentVerbs.filter((v) => v.id !== verbId);
    if (nextVerbs.length === currentVerbs.length) return false;
    personalLexicon = {
      ...personalLexicon,
      verbs: nextVerbs,
      updatedAt: Date.now()
    };
    await persistLexicon(personalLexicon);
    syncActiveCurriculum();
    return true;
  },

  async reloadCurriculum() {
    return hydrateExternalCurriculum();
  },

  async refreshCurriculum(): Promise<{ letterCount: number; verbCount: number; wordCount: number }> {
    const refreshed = await refreshFarscaCurriculumFromCdn();
    baseCurriculum = refreshed;
    syncActiveCurriculum("cdn/farsca/curriculum");
    return {
      letterCount: refreshed.letters.length,
      verbCount: refreshed.verbs.length,
      wordCount: personalLexicon.words.length
    };
  },

  exportLexiconJson(): string {
    return JSON.stringify(personalLexicon, null, 2);
  }
};
