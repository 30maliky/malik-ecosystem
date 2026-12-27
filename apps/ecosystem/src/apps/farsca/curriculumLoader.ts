import { compareSemver } from "@malik/shared";
import { idbDeleteAppData, idbReadAppData, idbReadCache, idbWriteCache } from "../../core/idbStorage";
import { publishFarscaCurriculumToCloud, readCachedCloudFarsca } from "../../core/contentSync";
import type { CurriculumData } from "./types";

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
    version: "2.0.0",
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
  return data.lessons.length * 1000 + data.letters.length * 10 + data.words.length;
}

function isNewerCurriculum(candidate: CurriculumData, baseline: CurriculumData): boolean {
  const verDiff = compareSemver(candidate.meta.version, baseline.meta.version);
  if (verDiff !== 0) return verDiff > 0;
  const candDate = candidate.meta.lastUpdated || "";
  const baseDate = baseline.meta.lastUpdated || "";
  if (candDate !== baseDate) return candDate > baseDate;
  return scoreCurriculum(candidate) > scoreCurriculum(baseline);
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

export async function saveFarscaCurriculum(next: CurriculumData): Promise<CurriculumData> {
  if (!isValidCurriculum(next)) {
    throw new Error("Geçersiz Farsça müfredat verisi.");
  }
  const normalized = normalizeCurriculum(next);
  await idbWriteCache(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, normalized);
  await publishFarscaCurriculumToCloud(normalized);
  return normalized;
}

export async function loadFarscaCurriculumAuto(): Promise<CurriculumData> {
  let localRaw = await idbReadCache<CurriculumData>(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY).catch(() => null);
  if (!localRaw) {
    const legacy = await idbReadAppData<CurriculumData>(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY).catch(() => null);
    if (isValidCurriculum(legacy)) {
      localRaw = legacy;
      await idbWriteCache(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, legacy).catch(() => undefined);
      await idbDeleteAppData(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY).catch(() => undefined);
    }
  }
  const cloudRaw = await readCachedCloudFarsca().catch(() => null);

  const localValid = isValidCurriculum(localRaw) ? normalizeCurriculum(localRaw) : null;
  const cloudValid = isValidCurriculum(cloudRaw) ? normalizeCurriculum(cloudRaw) : null;

  const hasLocal = Boolean(localValid && (localValid.lessons.length > 0 || localValid.letters.length > 0));
  const hasCloud = Boolean(cloudValid && (cloudValid.lessons.length > 0 || cloudValid.letters.length > 0));

  if (hasLocal || hasCloud) {
    let best: CurriculumData;
    let shouldPersistLocal = false;

    if (hasCloud && !hasLocal) {
      best = cloudValid!;
      shouldPersistLocal = true;
    } else if (hasLocal && !hasCloud) {
      best = localValid!;
    } else if (isNewerCurriculum(cloudValid!, localValid!)) {
      best = cloudValid!;
      shouldPersistLocal = true;
    } else {
      best = localValid!;
    }

    if (shouldPersistLocal) {
      await idbWriteCache(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, best).catch(() => undefined);
    }
    return best;
  }

  // Zero-install seed: automatically fetch from cloud CDN and populate IndexedDB + Firestore
  const fetched = await fetchCurriculumFromCdn(false);
  if (fetched) {
    await idbWriteCache(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, fetched).catch(() => undefined);
    await publishFarscaCurriculumToCloud(fetched).catch(() => undefined);
    return fetched;
  }

  return EMPTY_CURRICULUM;
}

/**
 * Pulls the authoritative curriculum directly from the cloud data CDN (`no-store`)
 * and mirrors it to IndexedDB + Firebase Firestore so all devices stay strictly in sync.
 */
export async function refreshFarscaCurriculumFromCdn(): Promise<CurriculumData> {
  const fetched = await fetchCurriculumFromCdn(true);
  if (!fetched) {
    throw new Error("CDN üzerinden Farsça müfredatı alınamadı.");
  }
  return saveFarscaCurriculum(fetched);
}
