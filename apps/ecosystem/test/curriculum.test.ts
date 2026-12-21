import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurriculumData } from "../src/apps/farsca/types";

const idbMock = vi.hoisted(() => ({
  idbReadAppData: vi.fn(),
  idbWriteAppData: vi.fn()
}));

const contentSyncMock = vi.hoisted(() => ({
  readCachedCloudFarsca: vi.fn(),
  publishFarscaCurriculumToCloud: vi.fn()
}));

vi.mock("../src/core/idbStorage", () => ({
  idbReadAppData: idbMock.idbReadAppData,
  idbWriteAppData: idbMock.idbWriteAppData
}));

vi.mock("../src/core/contentSync", () => ({
  readCachedCloudFarsca: contentSyncMock.readCachedCloudFarsca,
  publishFarscaCurriculumToCloud: contentSyncMock.publishFarscaCurriculumToCloud
}));

import {
  EMPTY_CURRICULUM,
  FARSCA_CACHE_APP_ID,
  FARSCA_CACHE_KEY,
  FARSCA_CDN_URLS,
  isValidCurriculum,
  loadFarscaCurriculumAuto,
  refreshFarscaCurriculumFromCdn,
  saveFarscaCurriculum,
  scoreCurriculum
} from "../src/apps/farsca/curriculumLoader";
import { curriculum, farscaActions } from "../src/apps/farsca/store";

function makeSampleCurriculum(lessonCount: number, wordCount: number, lastUpdated = "2026-04-01"): CurriculumData {
  const lessons = Array.from({ length: lessonCount }, (_, i) => ({
    id: `ders-${i + 1}`,
    number: i + 1,
    title: `Ders ${i + 1}`,
    date: lastUpdated,
    summary: `Özet ${i + 1}`,
    grammarNotes: [{ title: "Not", body: "Açıklama" }],
    letterIds: [],
    wordIds: [] as string[]
  }));

  const words = Array.from({ length: wordCount }, (_, i) => {
    const lessonId = lessons[0]?.id ?? "ders-1";
    const id = `word-${i + 1}`;
    if (lessons[0]) lessons[0].wordIds.push(id);
    return {
      id,
      lessonId,
      fa: `کلمه${i + 1}`,
      translit: `kaleme-${i + 1}`,
      spokenFa: null,
      spokenTranslit: null,
      tr: `kelime ${i + 1}`,
      letters: ["ک", "ل", "م", "ه"],
      category: "İsim",
      note: ""
    };
  });

  return {
    meta: {
      title: "Farsça Stüdyosu",
      subtitle: "Test Müfredatı",
      version: "1.0.0",
      lastUpdated,
      totalAlphabetCount: 32
    },
    lessons,
    letters: [],
    upcomingLetters: [],
    words,
    sentences: [],
    dialogues: [],
    verbs: []
  };
}

describe("Farsça curriculumLoader & store actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    idbMock.idbReadAppData.mockResolvedValue(null);
    idbMock.idbWriteAppData.mockResolvedValue(true);
    contentSyncMock.readCachedCloudFarsca.mockResolvedValue(null);
    contentSyncMock.publishFarscaCurriculumToCloud.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("validates curriculum schema and computes richness score", () => {
    expect(isValidCurriculum(EMPTY_CURRICULUM)).toBe(true);
    expect(isValidCurriculum(null)).toBe(false);
    expect(isValidCurriculum({ meta: {}, lessons: [] })).toBe(false);

    const small = makeSampleCurriculum(2, 15);
    const richer = makeSampleCurriculum(3, 5);
    expect(scoreCurriculum(small)).toBe(2015);
    expect(scoreCurriculum(richer)).toBe(3005);
    expect(scoreCurriculum(richer)).toBeGreaterThan(scoreCurriculum(small));
  });

  it("picks richer curriculum between IndexedDB and Firestore cloud cache", async () => {
    const localCur = makeSampleCurriculum(2, 10);
    const cloudCur = makeSampleCurriculum(4, 25);

    idbMock.idbReadAppData.mockResolvedValueOnce(localCur);
    contentSyncMock.readCachedCloudFarsca.mockResolvedValueOnce(cloudCur);

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const loaded = await loadFarscaCurriculumAuto();
    expect(loaded.lessons).toHaveLength(4);
    expect(loaded.words).toHaveLength(25);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(idbMock.idbWriteAppData).toHaveBeenCalledWith(
      FARSCA_CACHE_APP_ID,
      FARSCA_CACHE_KEY,
      expect.objectContaining({ lessons: expect.any(Array) })
    );
  });

  it("fetches from CDN automatically on zero-install and persists to IndexedDB + Firestore", async () => {
    const cdnCur = makeSampleCurriculum(5, 40);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => cdnCur
    });
    vi.stubGlobal("fetch", fetchMock);

    const loaded = await loadFarscaCurriculumAuto();
    expect(fetchMock).toHaveBeenCalledWith(FARSCA_CDN_URLS[0], undefined);
    expect(loaded.lessons).toHaveLength(5);
    expect(loaded.words).toHaveLength(40);
    expect(idbMock.idbWriteAppData).toHaveBeenCalledWith(
      FARSCA_CACHE_APP_ID,
      FARSCA_CACHE_KEY,
      expect.objectContaining({ words: expect.any(Array) })
    );
    expect(contentSyncMock.publishFarscaCurriculumToCloud).toHaveBeenCalledTimes(1);
  });

  it("falls back to secondary CDN mirror when primary fails", async () => {
    const cdnCur = makeSampleCurriculum(3, 12);
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("jsDelivr timeout"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => cdnCur
      });
    vi.stubGlobal("fetch", fetchMock);

    const loaded = await loadFarscaCurriculumAuto();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(2, FARSCA_CDN_URLS[1], undefined);
    expect(loaded.lessons).toHaveLength(3);
  });

  it("saveFarscaCurriculum validates and syncs to IndexedDB + Firestore", async () => {
    const sample = makeSampleCurriculum(1, 3);
    const saved = await saveFarscaCurriculum(sample);
    expect(saved.words).toHaveLength(3);
    expect(idbMock.idbWriteAppData).toHaveBeenCalledWith(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, saved);
    expect(contentSyncMock.publishFarscaCurriculumToCloud).toHaveBeenCalledWith(saved);

    await expect(saveFarscaCurriculum({ invalid: true } as unknown as CurriculumData)).rejects.toThrow();
  });

  it("refreshFarscaCurriculumFromCdn forces no-store and preserves custom user words", async () => {
    const current = makeSampleCurriculum(1, 1);
    current.words.push({
      id: "custom-ketab",
      lessonId: "ders-1",
      fa: "کتاب",
      translit: "ketâb",
      spokenFa: null,
      spokenTranslit: null,
      tr: "kitap",
      letters: ["ک", "ت", "ا", "ب"],
      category: "Özel",
      note: ""
    });
    const remote = makeSampleCurriculum(2, 2);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => remote
    });
    vi.stubGlobal("fetch", fetchMock);

    const merged = await refreshFarscaCurriculumFromCdn(current);
    expect(fetchMock).toHaveBeenCalledWith(FARSCA_CDN_URLS[0], { cache: "no-store" });
    expect(merged.lessons).toHaveLength(2);
    expect(merged.words.some((w) => w.id === "custom-ketab")).toBe(true);
    expect(contentSyncMock.publishFarscaCurriculumToCloud).toHaveBeenCalledTimes(1);
  });

  it("farscaActions.addWord adds unique word, persists to cloud, and updates curriculum", async () => {
    const base = makeSampleCurriculum(2, 2);
    await farscaActions.importCurriculum(base);
    vi.clearAllMocks();

    const added = await farscaActions.addWord({
      fa: "درخت",
      translit: "deraxt",
      tr: "ağaç",
      lessonId: 2,
      pos: "İsim"
    });

    expect(added.id).toBe("deraxt");
    expect(added.lessonId).toBe("ders-2");
    expect(added.category).toBe("İsim");
    expect(curriculum.words.some((w) => w.id === "deraxt")).toBe(true);
    expect(curriculum.lessons.find((l) => l.id === "ders-2")?.wordIds).toContain("deraxt");
    expect(idbMock.idbWriteAppData).toHaveBeenCalledTimes(1);
    expect(contentSyncMock.publishFarscaCurriculumToCloud).toHaveBeenCalledTimes(1);

    // Duplicate transliteration receives unique suffix
    const duplicate = await farscaActions.addWord({
      fa: "درخت",
      translit: "deraxt",
      tr: "ağaç 2",
      lessonId: 2
    });
    expect(duplicate.id).toBe("deraxt-2");

    const exported = JSON.parse(farscaActions.exportCurriculumJson()) as CurriculumData;
    expect(exported.words.some((w) => w.id === "deraxt-2")).toBe(true);
  });
});
