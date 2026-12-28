import { idbReadCache, idbWriteCache } from "../../core/idbStorage";
import type { MathContentPayload } from "./types";

const CACHE_NS = "math101";
const CACHE_KEY = "content_cache_v1";

export const MATH101_CDN_URLS = [
  "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem@data/math101/content.json",
  "https://raw.githubusercontent.com/30maliky/malik-ecosystem/data/math101/content.json"
] as const;

let memContent: MathContentPayload | null = null;
let inflight: Promise<MathContentPayload | null> | null = null;

function isValidPayload(raw: unknown): raw is MathContentPayload {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Partial<MathContentPayload>;
  return Array.isArray(obj.sections) && Array.isArray(obj.questions) && obj.questions.length > 0;
}

async function fetchFromCdn(noStore: boolean): Promise<MathContentPayload | null> {
  for (const url of MATH101_CDN_URLS) {
    try {
      const res = await fetch(url, noStore ? { cache: "no-store" } : undefined);
      if (!res.ok) continue;
      const parsed: unknown = await res.json();
      if (isValidPayload(parsed)) {
        return parsed;
      }
    } catch {
      // try next mirror
    }
  }
  return null;
}

export function getCachedMathContent(): MathContentPayload | null {
  return memContent;
}

export async function loadMathContent(forceRefresh = false): Promise<MathContentPayload | null> {
  if (!forceRefresh && memContent) return memContent;
  if (!forceRefresh && inflight) return inflight;

  const task = (async () => {
    if (!forceRefresh) {
      const cached = await idbReadCache<MathContentPayload>(CACHE_NS, CACHE_KEY).catch(() => null);
      if (isValidPayload(cached)) {
        memContent = cached;
        return cached;
      }
    }

    const fresh = await fetchFromCdn(forceRefresh);
    if (fresh) {
      memContent = fresh;
      await idbWriteCache(CACHE_NS, CACHE_KEY, fresh).catch(() => undefined);
      return fresh;
    }
    return memContent;
  })().finally(() => {
    inflight = null;
  });

  if (!forceRefresh) inflight = task;
  return task;
}
