import { idbDeleteAppData, idbReadAppData, idbReadCache, idbWriteCache } from "../../core/idbStorage";
import type { GymExerciseRaw } from "./types";

export const DEFAULT_CATALOGUE_META_URLS = [
  "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem-data@main/gym/meta.json",
  "https://raw.githubusercontent.com/30maliky/malik-ecosystem-data/main/gym/meta.json"
] as const;

export const DEFAULT_CATALOGUE_DATA_URLS = [
  "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem-data@main/gym/catalogue.json",
  "https://raw.githubusercontent.com/30maliky/malik-ecosystem-data/main/gym/catalogue.json"
] as const;

const IDB_APP_ID = "gym";
const IDB_CACHE_KEY = "catalogue_cache_v2";
const REVALIDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface CachedGymCatalogue {
  version: number;
  sha256: string;
  count: number;
  updatedAt: string;
  items: GymExerciseRaw[];
}

export interface GymCatalogueMeta {
  version?: number;
  sha256?: string;
  count?: number;
  updatedAt?: string;
}

export type GymCatalogueSource = "none" | "idb" | "cdn";

export interface GymCatalogueStatus {
  count: number;
  source: GymCatalogueSource;
  updatedAt: string | null;
  sha256: string | null;
}

export interface GymCatalogueRefreshResult {
  ok: boolean;
  count: number;
  updatedAt: string | null;
  error?: string;
}

let cachedCatalogue: GymExerciseRaw[] | null = null;
let inflightLoad: Promise<GymExerciseRaw[]> | null = null;
let inflightRevalidate: Promise<void> | null = null;
let byIdMap: Map<string, GymExerciseRaw> | null = null;
let catalogueSource: GymCatalogueSource = "none";
let catalogueUpdatedAt: string | null = null;
let catalogueSha256: string | null = null;

const catalogueListeners = new Set<() => void>();

function emitCatalogueChange(): void {
  for (const listener of catalogueListeners) {
    try {
      listener();
    } catch (err) {
      console.warn("[gym] Catalogue subscriber error:", err);
    }
  }
}

export function subscribeGymCatalogue(listener: () => void): () => void {
  catalogueListeners.add(listener);
  return () => {
    catalogueListeners.delete(listener);
  };
}

export function getGymCatalogueStatus(): GymCatalogueStatus {
  return {
    count: cachedCatalogue?.length ?? 0,
    source: catalogueSource,
    updatedAt: catalogueUpdatedAt,
    sha256: catalogueSha256
  };
}

function sanitizeCatalogueItems(raw: unknown): GymExerciseRaw[] {
  if (!Array.isArray(raw)) return [];
  const clean: GymExerciseRaw[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const ex = entry as GymExerciseRaw;
    if (typeof ex.id !== "string" || ex.id.trim().length === 0) continue;
    if (typeof ex.n !== "string" || ex.n.trim().length === 0) continue;
    clean.push(ex);
  }
  return clean;
}

function applyInMemoryCatalogue(
  items: GymExerciseRaw[],
  source: Exclude<GymCatalogueSource, "none">,
  updatedAt: string | null,
  sha256: string | null
): void {
  cachedCatalogue = items;
  byIdMap = new Map(items.map((item) => [item.id, item]));
  catalogueSource = source;
  catalogueUpdatedAt = updatedAt;
  catalogueSha256 = sha256 && sha256.length > 0 ? sha256 : null;
  emitCatalogueChange();
}

async function fetchJsonWithFallback<T>(
  urls: readonly string[],
  init?: RequestInit
): Promise<T | null> {
  for (const url of urls) {
    try {
      const res = await fetch(url, init);
      if (!res.ok) continue;
      return (await res.json()) as T;
    } catch (err) {
      console.warn(`[gym] Failed to fetch ${url}:`, err);
    }
  }
  return null;
}

async function fetchAndCacheFromCdn(
  noStore: boolean,
  preloadedMeta?: GymCatalogueMeta | null
): Promise<CachedGymCatalogue | null> {
  const fetchInit: RequestInit = noStore ? { cache: "no-store" } : {};
  const metaPromise =
    preloadedMeta !== undefined
      ? Promise.resolve(preloadedMeta)
      : fetchJsonWithFallback<GymCatalogueMeta>(DEFAULT_CATALOGUE_META_URLS, {
          cache: "no-store"
        });
  const dataPromise = fetchJsonWithFallback<GymExerciseRaw[]>(
    DEFAULT_CATALOGUE_DATA_URLS,
    fetchInit
  );

  const [meta, rawData] = await Promise.all([metaPromise, dataPromise]);
  const items = sanitizeCatalogueItems(rawData);
  if (items.length === 0) return null;

  const nowIso = new Date().toISOString();
  const record: CachedGymCatalogue = {
    version: typeof meta?.version === "number" ? meta.version : 1,
    sha256: typeof meta?.sha256 === "string" ? meta.sha256 : "",
    count: items.length,
    updatedAt: typeof meta?.updatedAt === "string" && meta.updatedAt.trim().length > 0
      ? meta.updatedAt
      : nowIso,
    items
  };

  await idbWriteCache(IDB_APP_ID, IDB_CACHE_KEY, record).catch((err) => {
    console.warn("[gym] Failed to persist catalogue to IndexedDB:", err);
  });

  applyInMemoryCatalogue(items, "cdn", record.updatedAt, record.sha256);
  return record;
}

function shouldRevalidate(cached: CachedGymCatalogue): boolean {
  if (!cached.sha256 || !cached.updatedAt) return true;
  const updatedMs = Date.parse(cached.updatedAt);
  if (!Number.isFinite(updatedMs)) return true;
  return Date.now() - updatedMs >= REVALIDATE_INTERVAL_MS;
}

function revalidateInBackground(cached: CachedGymCatalogue): Promise<void> {
  if (!shouldRevalidate(cached)) return Promise.resolve();
  if (inflightRevalidate) return inflightRevalidate;

  inflightRevalidate = (async () => {
    try {
      const meta = await fetchJsonWithFallback<GymCatalogueMeta>(
        DEFAULT_CATALOGUE_META_URLS,
        { cache: "no-store" }
      );
      if (!meta) return;

      const remoteSha = typeof meta.sha256 === "string" ? meta.sha256 : "";
      if (remoteSha && remoteSha === cached.sha256) {
        return;
      }

      await fetchAndCacheFromCdn(true, meta);
    } catch (err) {
      console.warn("[gym] Background catalogue revalidation failed:", err);
    }
  })().finally(() => {
    inflightRevalidate = null;
  });

  return inflightRevalidate;
}

export async function loadGymCatalogue(): Promise<GymExerciseRaw[]> {
  if (cachedCatalogue && cachedCatalogue.length > 0) return cachedCatalogue;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    let cached = await idbReadCache<CachedGymCatalogue>(
      IDB_APP_ID,
      IDB_CACHE_KEY
    ).catch(() => null);

    // One-time migration: move legacy catalogue out of synced appData store into isolated cdnCache
    if (!cached) {
      const legacy = await idbReadAppData<CachedGymCatalogue>(
        IDB_APP_ID,
        IDB_CACHE_KEY
      ).catch(() => null);
      if (legacy && Array.isArray(legacy.items) && legacy.items.length > 0) {
        cached = legacy;
        await idbWriteCache(IDB_APP_ID, IDB_CACHE_KEY, legacy).catch(() => undefined);
        await idbDeleteAppData(IDB_APP_ID, IDB_CACHE_KEY).catch(() => undefined);
      }
    }

    if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
      const items = sanitizeCatalogueItems(cached.items);
      if (items.length > 0) {
        applyInMemoryCatalogue(
          items,
          "idb",
          typeof cached.updatedAt === "string" ? cached.updatedAt : null,
          typeof cached.sha256 === "string" ? cached.sha256 : null
        );
        void revalidateInBackground(cached);
        return items;
      }
    }

    const fresh = await fetchAndCacheFromCdn(false);
    return fresh ? fresh.items : [];
  })().finally(() => {
    inflightLoad = null;
  });

  return inflightLoad;
}

export async function refreshGymCatalogue(): Promise<GymCatalogueRefreshResult> {
  try {
    const fresh = await fetchAndCacheFromCdn(true);
    if (!fresh) {
      return {
        ok: false,
        count: cachedCatalogue?.length ?? 0,
        updatedAt: catalogueUpdatedAt,
        error: "CDN kaynaklarından egzersiz kataloğu indirilemedi."
      };
    }
    return {
      ok: true,
      count: fresh.count,
      updatedAt: fresh.updatedAt
    };
  } catch (err) {
    return {
      ok: false,
      count: cachedCatalogue?.length ?? 0,
      updatedAt: catalogueUpdatedAt,
      error: err instanceof Error ? err.message : "Katalog yenilenirken beklenmeyen hata oluştu."
    };
  }
}

export function __resetGymCatalogueForTest(): void {
  cachedCatalogue = null;
  inflightLoad = null;
  inflightRevalidate = null;
  byIdMap = null;
  catalogueSource = "none";
  catalogueUpdatedAt = null;
  catalogueSha256 = null;
  catalogueListeners.clear();
}

export function getCachedCatalogue(): GymExerciseRaw[] {
  return cachedCatalogue ?? [];
}

export function findExerciseInCatalogue(
  id: string,
  customExercises: GymExerciseRaw[] = []
): GymExerciseRaw | undefined {
  const custom = customExercises.find((e) => e.id === id);
  if (custom) return custom;
  return byIdMap?.get(id);
}

export const DEFAULT_REMOTE_MEDIA_BASE_URL =
  "https://huggingface.co/datasets/30maliky/malik-gym-media/resolve/main";

/**
 * Resolves exercise looping MP4 demo video URL.
 * Uses user-configured mediaBaseUrl if set, otherwise streams directly from
 * the public Hugging Face CDN (`30maliky/malik-gym-media`) on Desktop, Web, and Mobile.
 */
export function getExerciseVideoUrl(id: string, customBaseUrl?: string): string | null {
  if (!id || id.startsWith("custom-")) return null;
  const base = (customBaseUrl || DEFAULT_REMOTE_MEDIA_BASE_URL).trim().replace(/\/+$/, "");
  if (base) {
    return `${base}/clip/${encodeURIComponent(id)}.mp4`;
  }
  return null;
}

export function getExerciseStillUrl(id: string, customBaseUrl?: string): string | null {
  if (!id || id.startsWith("custom-")) return null;
  const base = (customBaseUrl || DEFAULT_REMOTE_MEDIA_BASE_URL).trim().replace(/\/+$/, "");
  if (base) {
    return `${base}/still/${encodeURIComponent(id)}.webp`;
  }
  return null;
}
