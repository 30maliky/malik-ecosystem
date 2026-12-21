import { idbReadAppData, idbWriteAppData } from "../../core/idbStorage";
import { publishFarscaCurriculumToCloud, readCachedCloudFarsca } from "../../core/contentSync";
import type { CurriculumData, Word } from "./types";

export const FARSCA_CACHE_APP_ID = "farsca";
export const FARSCA_CACHE_KEY = "curriculum_cache_v1";

export const FARSCA_CDN_URLS = [
  "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem-data@main/farsca/curriculum.json",
  "https://raw.githubusercontent.com/30maliky/malik-ecosystem-data/main/farsca/curriculum.json"
] as const;

export const EMPTY_CURRICULUM: CurriculumData = {
  meta: {
    title: "Farsça Stüdyosu",
    subtitle: "Bulut Müfredatı",
    version: "1.0.0",
    lastUpdated: "",
    totalAlphabetCount: 32
  },
  lessons: [],
  letters: [],
  upcomingLetters: [],
  words: [],
  sentences: [],
  dialogues: [],
  verbs: []
};

export function isValidCurriculum(value: unknown): value is CurriculumData {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  if (!obj.meta || typeof obj.meta !== "object") return false;
  return (
    Array.isArray(obj.lessons) &&
    Array.isArray(obj.letters) &&
    Array.isArray(obj.words) &&
    Array.isArray(obj.sentences) &&
    Array.isArray(obj.dialogues) &&
    Array.isArray(obj.verbs)
  );
}

function normalizeCurriculum(raw: CurriculumData): CurriculumData {
  return {
    meta: {
      title: raw.meta?.title || EMPTY_CURRICULUM.meta.title,
      subtitle: raw.meta?.subtitle || EMPTY_CURRICULUM.meta.subtitle,
      version: raw.meta?.version || EMPTY_CURRICULUM.meta.version,
      lastUpdated: raw.meta?.lastUpdated || "",
      totalAlphabetCount:
        typeof raw.meta?.totalAlphabetCount === "number" ? raw.meta.totalAlphabetCount : 32
    },
    lessons: Array.isArray(raw.lessons) ? raw.lessons : [],
    letters: Array.isArray(raw.letters) ? raw.letters : [],
    upcomingLetters: Array.isArray(raw.upcomingLetters) ? raw.upcomingLetters : [],
    words: Array.isArray(raw.words) ? raw.words : [],
    sentences: Array.isArray(raw.sentences) ? raw.sentences : [],
    dialogues: Array.isArray(raw.dialogues) ? raw.dialogues : [],
    verbs: Array.isArray(raw.verbs) ? raw.verbs : []
  };
}

export function scoreCurriculum(data: CurriculumData | null | undefined): number {
  if (!data) return 0;
  return data.lessons.length * 1000 + data.words.length;
}

async function fetchCurriculumFromCdn(noStore: boolean): Promise<CurriculumData | null> {
  if (typeof fetch !== "function") return null;

  for (const url of FARSCA_CDN_URLS) {
    try {
      const res = await fetch(url, noStore ? { cache: "no-store" } : undefined);
      if (!res.ok) continue;
      const parsed: unknown = await res.json();
      if (isValidCurriculum(parsed)) {
        return normalizeCurriculum(parsed);
      }
    } catch {
      // Try next mirror
    }
  }

  return null;
}

function mergeCustomWords(remote: CurriculumData, current?: CurriculumData | null): CurriculumData {
  if (!current || !isValidCurriculum(current) || current.words.length === 0) {
    return remote;
  }

  const remoteWordIds = new Set(remote.words.map((w) => w.id));
  const extraWords: Word[] = current.words.filter((w) => !remoteWordIds.has(w.id));
  if (extraWords.length === 0) return remote;

  const extraByLesson = new Map<string, string[]>();
  for (const word of extraWords) {
    const list = extraByLesson.get(word.lessonId) ?? [];
    list.push(word.id);
    extraByLesson.set(word.lessonId, list);
  }

  const mergedLessons = remote.lessons.map((lesson) => {
    const additions = extraByLesson.get(lesson.id);
    if (!additions || additions.length === 0) return lesson;
    const existing = new Set(lesson.wordIds);
    const nextIds = [...lesson.wordIds];
    for (const id of additions) {
      if (!existing.has(id)) nextIds.push(id);
    }
    return { ...lesson, wordIds: nextIds };
  });

  return {
    ...remote,
    lessons: mergedLessons,
    words: [...remote.words, ...extraWords]
  };
}

export async function saveFarscaCurriculum(next: CurriculumData): Promise<CurriculumData> {
  if (!isValidCurriculum(next)) {
    throw new Error("Geçersiz Farsça müfredat verisi.");
  }
  const normalized = normalizeCurriculum(next);
  await idbWriteAppData(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, normalized);
  await publishFarscaCurriculumToCloud(normalized);
  return normalized;
}

export async function loadFarscaCurriculumAuto(): Promise<CurriculumData> {
  const [localRaw, cloudRaw] = await Promise.all([
    idbReadAppData<CurriculumData>(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY).catch(() => null),
    readCachedCloudFarsca().catch(() => null)
  ]);

  const localValid = isValidCurriculum(localRaw) ? normalizeCurriculum(localRaw) : null;
  const cloudValid = isValidCurriculum(cloudRaw) ? normalizeCurriculum(cloudRaw) : null;

  const localScore = scoreCurriculum(localValid);
  const cloudScore = scoreCurriculum(cloudValid);

  if (localScore > 0 || cloudScore > 0) {
    let best: CurriculumData;
    let shouldPersistLocal = false;

    if (cloudValid && cloudScore > localScore) {
      best = cloudValid;
      shouldPersistLocal = true;
    } else if (localValid && localScore > cloudScore) {
      best = localValid;
    } else if (cloudValid && localValid) {
      const cloudDate = cloudValid.meta.lastUpdated || "";
      const localDate = localValid.meta.lastUpdated || "";
      if (cloudDate > localDate) {
        best = cloudValid;
        shouldPersistLocal = true;
      } else {
        best = localValid;
      }
    } else {
      best = (cloudValid ?? localValid)!;
      shouldPersistLocal = !localValid;
    }

    if (shouldPersistLocal) {
      await idbWriteAppData(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, best).catch(() => undefined);
    }
    return best;
  }

  // Zero-install seed: automatically fetch from CDN and populate IndexedDB + Firestore
  const fetched = await fetchCurriculumFromCdn(false);
  if (fetched) {
    await idbWriteAppData(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, fetched).catch(() => undefined);
    await publishFarscaCurriculumToCloud(fetched).catch(() => undefined);
    return fetched;
  }

  return EMPTY_CURRICULUM;
}

export async function refreshFarscaCurriculumFromCdn(
  current?: CurriculumData | null
): Promise<CurriculumData> {
  const fetched = await fetchCurriculumFromCdn(true);
  if (!fetched) {
    throw new Error("CDN üzerinden Farsça müfredatı alınamadı.");
  }

  const baseCurrent =
    current ??
    (await idbReadAppData<CurriculumData>(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY).catch(() => null));

  const merged = mergeCustomWords(fetched, baseCurrent);
  return saveFarscaCurriculum(merged);
}
