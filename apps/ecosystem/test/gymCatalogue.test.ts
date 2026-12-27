import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GymExerciseRaw } from "../src/apps/gym/types";

const { idbStore, mockIdbReadCache, mockIdbWriteCache, mockIdbReadAppData, mockIdbDeleteAppData } = vi.hoisted(() => {
  const store = new Map<string, unknown>();
  return {
    idbStore: store,
    mockIdbReadCache: vi.fn(async (appId: string, key: string) => {
      return (store.get(`${appId}:${key}`) ?? null) as unknown;
    }),
    mockIdbWriteCache: vi.fn(async (appId: string, key: string, value: unknown) => {
      store.set(`${appId}:${key}`, value);
      return true;
    }),
    mockIdbReadAppData: vi.fn(async () => null),
    mockIdbDeleteAppData: vi.fn(async () => true)
  };
});

vi.mock("../src/core/idbStorage", () => ({
  idbReadCache: mockIdbReadCache,
  idbWriteCache: mockIdbWriteCache,
  idbReadAppData: mockIdbReadAppData,
  idbDeleteAppData: mockIdbDeleteAppData
}));

import {
  __resetGymCatalogueForTest,
  DEFAULT_CATALOGUE_DATA_URLS,
  DEFAULT_CATALOGUE_META_URLS,
  findExerciseInCatalogue,
  getGymCatalogueStatus,
  loadGymCatalogue,
  refreshGymCatalogue,
  type CachedGymCatalogue
} from "../src/apps/gym/catalogue";

const SAMPLE_EXERCISES: GymExerciseRaw[] = [
  {
    id: "ex-bench",
    n: "Bench Press",
    bp: "chest",
    eq: "barbell",
    tg: "pectorals",
    cat: "strength",
    ins: ["Sırtüstü uzan", "Barı indir ve it"]
  },
  {
    id: "ex-squat",
    n: "Back Squat",
    bp: "upper legs",
    eq: "barbell",
    tg: "quadriceps",
    cat: "strength",
    ins: ["Barı omuzlara al", "Çömel ve kalk"]
  }
];

function mockJsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body
  } as unknown as Response;
}

describe("Gym catalogue IndexedDB + CDN loader", () => {
  beforeEach(() => {
    idbStore.clear();
    mockIdbReadCache.mockClear();
    mockIdbWriteCache.mockClear();
    mockIdbReadAppData.mockClear();
    mockIdbDeleteAppData.mockClear();
    __resetGymCatalogueForTest();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("downloads from CDN on first load, filters empty names, and writes to IndexedDB", async () => {
    const rawWithInvalid = [
      ...SAMPLE_EXERCISES,
      { id: "ex-empty-name", n: "   ", bp: "chest", eq: "barbell", tg: "pectorals", cat: "strength" },
      { id: "   ", n: "No ID", bp: "chest", eq: "barbell", tg: "pectorals", cat: "strength" }
    ];

    const fetchMock = vi.fn(async (url: string) => {
      if (url === DEFAULT_CATALOGUE_META_URLS[0]) {
        return mockJsonResponse({
          version: 2,
          sha256: "abc123",
          count: 2,
          updatedAt: "2026-12-20T10:00:00.000Z"
        });
      }
      if (url === DEFAULT_CATALOGUE_DATA_URLS[0]) {
        return mockJsonResponse(rawWithInvalid);
      }
      return mockJsonResponse({}, false, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const items = await loadGymCatalogue();

    expect(items).toHaveLength(2);
    expect(items.map((x) => x.id)).toEqual(["ex-bench", "ex-squat"]);
    expect(mockIdbWriteCache).toHaveBeenCalledTimes(1);
    expect(mockIdbWriteCache).toHaveBeenCalledWith(
      "gym",
      "catalogue_cache_v2",
      expect.objectContaining({
        version: 2,
        sha256: "abc123",
        count: 2,
        updatedAt: "2026-12-20T10:00:00.000Z",
        items: SAMPLE_EXERCISES
      })
    );
    expect(getGymCatalogueStatus()).toEqual({
      count: 2,
      source: "cdn",
      updatedAt: "2026-12-20T10:00:00.000Z",
      sha256: "abc123"
    });
  });

  it("loads immediately from IndexedDB on subsequent startup without fetching CDN", async () => {
    const cachedRecord: CachedGymCatalogue = {
      version: 2,
      sha256: "cached-sha",
      count: SAMPLE_EXERCISES.length,
      updatedAt: new Date().toISOString(),
      items: SAMPLE_EXERCISES
    };
    idbStore.set("gym:catalogue_cache_v2", cachedRecord);

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const items = await loadGymCatalogue();

    expect(items).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getGymCatalogueStatus()).toEqual({
      count: 2,
      source: "idb",
      updatedAt: cachedRecord.updatedAt,
      sha256: "cached-sha"
    });
  });

  it("falls back to secondary raw.githubusercontent CDN when primary jsDelivr fails", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === DEFAULT_CATALOGUE_META_URLS[0] || url === DEFAULT_CATALOGUE_DATA_URLS[0]) {
        throw new Error("jsDelivr unreachable");
      }
      if (url === DEFAULT_CATALOGUE_META_URLS[1]) {
        return mockJsonResponse({
          version: 2,
          sha256: "fallback-sha",
          count: 2,
          updatedAt: "2026-12-21T08:00:00.000Z"
        });
      }
      if (url === DEFAULT_CATALOGUE_DATA_URLS[1]) {
        return mockJsonResponse(SAMPLE_EXERCISES);
      }
      return mockJsonResponse({}, false, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const items = await loadGymCatalogue();

    expect(items).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith(DEFAULT_CATALOGUE_META_URLS[0], expect.anything());
    expect(fetchMock).toHaveBeenCalledWith(DEFAULT_CATALOGUE_META_URLS[1], expect.anything());
    expect(fetchMock).toHaveBeenCalledWith(DEFAULT_CATALOGUE_DATA_URLS[0], expect.anything());
    expect(fetchMock).toHaveBeenCalledWith(DEFAULT_CATALOGUE_DATA_URLS[1], expect.anything());
    expect(getGymCatalogueStatus().sha256).toBe("fallback-sha");
  });

  it("forces a fresh no-store CDN download on refreshGymCatalogue()", async () => {
    const updatedList: GymExerciseRaw[] = [
      ...SAMPLE_EXERCISES,
      {
        id: "ex-deadlift",
        n: "Deadlift",
        bp: "back",
        eq: "barbell",
        tg: "hamstrings",
        cat: "strength"
      }
    ];

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(init?.cache).toBe("no-store");
      if (url === DEFAULT_CATALOGUE_META_URLS[0]) {
        return mockJsonResponse({
          version: 3,
          sha256: "fresh-sha",
          count: 3,
          updatedAt: "2026-12-21T12:00:00.000Z"
        });
      }
      if (url === DEFAULT_CATALOGUE_DATA_URLS[0]) {
        return mockJsonResponse(updatedList);
      }
      return mockJsonResponse({}, false, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await refreshGymCatalogue();

    expect(res).toEqual({
      ok: true,
      count: 3,
      updatedAt: "2026-12-21T12:00:00.000Z"
    });
    expect(getGymCatalogueStatus()).toEqual({
      count: 3,
      source: "cdn",
      updatedAt: "2026-12-21T12:00:00.000Z",
      sha256: "fresh-sha"
    });
    expect(mockIdbWriteCache).toHaveBeenCalledTimes(1);
  });

  it("resolves both custom exercises and loaded catalogue exercises in findExerciseInCatalogue()", async () => {
    idbStore.set("gym:catalogue_cache_v2", {
      version: 2,
      sha256: "lookup-sha",
      count: SAMPLE_EXERCISES.length,
      updatedAt: new Date().toISOString(),
      items: SAMPLE_EXERCISES
    });
    vi.stubGlobal("fetch", vi.fn());

    await loadGymCatalogue();

    const customExercise: GymExerciseRaw = {
      id: "custom-1",
      n: "Özel Hareket",
      bp: "shoulders",
      eq: "dumbbell",
      tg: "side delts",
      cat: "strength",
      custom: true
    };

    expect(findExerciseInCatalogue("ex-bench", [customExercise])?.n).toBe("Bench Press");
    expect(findExerciseInCatalogue("custom-1", [customExercise])?.n).toBe("Özel Hareket");
    expect(findExerciseInCatalogue("missing-id", [customExercise])).toBeUndefined();
  });
});
