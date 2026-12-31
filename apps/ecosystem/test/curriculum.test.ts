import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurriculumData } from "../src/apps/farsca/types";

const idbMock = vi.hoisted(() => ({
  idbReadCache: vi.fn(),
  idbWriteCache: vi.fn(),
  idbReadAppData: vi.fn(),
  idbWriteAppData: vi.fn().mockResolvedValue(true),
  idbDeleteAppData: vi.fn().mockResolvedValue(true),
  idbListAppData: vi.fn().mockResolvedValue([]),
  idbGetPref: vi.fn().mockResolvedValue(null),
  idbSetPref: vi.fn().mockResolvedValue(undefined)
}));

const contentSyncMock = vi.hoisted(() => ({
  readCachedCloudFarsca: vi.fn(),
  publishFarscaCurriculumToCloud: vi.fn()
}));

vi.mock("../src/core/idbStorage", () => ({
  idbReadCache: idbMock.idbReadCache,
  idbWriteCache: idbMock.idbWriteCache,
  idbReadAppData: idbMock.idbReadAppData,
  idbWriteAppData: idbMock.idbWriteAppData,
  idbDeleteAppData: idbMock.idbDeleteAppData,
  idbListAppData: idbMock.idbListAppData,
  idbGetPref: idbMock.idbGetPref,
  idbSetPref: idbMock.idbSetPref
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
    idbMock.idbReadCache.mockResolvedValue(null);
    idbMock.idbWriteCache.mockResolvedValue(true);
    idbMock.idbReadAppData.mockResolvedValue(null);
    idbMock.idbDeleteAppData.mockResolvedValue(true);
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

  it("picks newer curriculum version between IndexedDB and Firestore cloud cache", async () => {
    const localCur = makeSampleCurriculum(2, 10);
    const cloudCur = makeSampleCurriculum(1, 0, "2026-12-26");
    cloudCur.meta.version = "2.0.0";

    idbMock.idbReadCache.mockResolvedValueOnce(localCur);
    contentSyncMock.readCachedCloudFarsca.mockResolvedValueOnce(cloudCur);

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const loaded = await loadFarscaCurriculumAuto();
    expect(loaded.meta.version).toBe("2.0.0");
    expect(loaded.lessons).toHaveLength(1);
    expect(loaded.words).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(idbMock.idbWriteCache).toHaveBeenCalledWith(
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
    expect(idbMock.idbWriteCache).toHaveBeenCalledWith(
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
    expect(idbMock.idbWriteCache).toHaveBeenCalledWith(FARSCA_CACHE_APP_ID, FARSCA_CACHE_KEY, saved);
    expect(contentSyncMock.publishFarscaCurriculumToCloud).toHaveBeenCalledWith(saved);

    await expect(saveFarscaCurriculum({ invalid: true } as unknown as CurriculumData)).rejects.toThrow();
  });

  it("refreshFarscaCurriculumFromCdn forces no-store and replaces local cache with authoritative cloud payload", async () => {
    const remote = makeSampleCurriculum(1, 0, "2026-12-26");
    remote.meta.version = "2.0.0";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => remote
    });
    vi.stubGlobal("fetch", fetchMock);

    const refreshed = await refreshFarscaCurriculumFromCdn();
    expect(fetchMock).toHaveBeenCalledWith(FARSCA_CDN_URLS[0], { cache: "no-store" });
    expect(refreshed.lessons).toHaveLength(1);
    expect(refreshed.words).toHaveLength(0);
    expect(contentSyncMock.publishFarscaCurriculumToCloud).toHaveBeenCalledTimes(1);
  });

  it("farscaActions personal lexicon manages AI words, updates, deletions, and dialogues", async () => {
    const { added, skipped } = await farscaActions.addWords([
      {
        fa: "درخت",
        translit: "deraxt",
        tr: "ağaç",
        category: "Doğa",
        pos: "İsim",
        example: {
          fa: "این درخت بزرگ است.",
          translit: "in deraxt bozorg ast.",
          tr: "Bu ağaç büyük."
        }
      },
      // Same Persian word should be skipped as duplicate
      {
        fa: "درخت",
        translit: "deraxt",
        tr: "ağaç kopya"
      }
    ]);

    expect(added).toHaveLength(1);
    expect(skipped).toBe(1);
    expect(added[0]!.id).toBe("deraxt");
    expect(added[0]!.category).toBe("Doğa");
    expect(curriculum.words.some((w) => w.id === "deraxt")).toBe(true);
    expect(curriculum.sentences.some((s) => s.fa === "این درخت بزرگ است.")).toBe(true);

    const updated = await farscaActions.updateWord("deraxt", {
      tr: "ağaç (güncel)",
      note: "Yeni not"
    });
    expect(updated?.tr).toBe("ağaç (güncel)");
    expect(updated?.note).toBe("Yeni not");

    const dlg = await farscaActions.addDialogue({
      title: "Parkta Sohbet",
      level: "A1",
      lines: [
        {
          speaker: "Ali",
          fa: "این درخت زیباست.",
          spokenFa: "این درخت قشنگه.",
          translit: "in deraxt zibâst.",
          tr: "Bu ağaç güzel.",
          wordRefs: [{ surface: "درخت", wordId: "deraxt" }]
        }
      ]
    });
    expect(curriculum.dialogues.some((d) => d.id === dlg.id)).toBe(true);

    const deleted = await farscaActions.deleteWord("deraxt");
    expect(deleted).toBe(true);
    expect(curriculum.words.some((w) => w.id === "deraxt")).toBe(false);

    const deletedDlg = await farscaActions.deleteDialogue(dlg.id);
    expect(deletedDlg).toBe(true);
  });
});
