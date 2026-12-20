import type { GymExerciseRaw } from "./types";

let cachedCatalogue: GymExerciseRaw[] | null = null;
let inflightLoad: Promise<GymExerciseRaw[]> | null = null;
let byIdMap: Map<string, GymExerciseRaw> | null = null;

export async function loadGymCatalogue(): Promise<GymExerciseRaw[]> {
  if (cachedCatalogue) return cachedCatalogue;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    try {
      const res = await fetch("./offline-hubs/gym/catalogue.json", { cache: "force-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as GymExerciseRaw[];
      if (Array.isArray(data)) {
        cachedCatalogue = data;
        byIdMap = new Map(data.map((item) => [item.id, item]));
        return data;
      }
      return [];
    } catch (err) {
      console.warn("[gym] Failed to load exercise catalogue:", err);
      return [];
    } finally {
      inflightLoad = null;
    }
  })();

  return inflightLoad;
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
 * - On Electron desktop: served instantly at 0ms from local disk via /__gym_media/clip/<id>.mp4
 * - On Web / Mobile: uses user-configured mediaBaseUrl if set, otherwise Hugging Face CDN
 */
export function getExerciseVideoUrl(id: string, customBaseUrl?: string): string | null {
  if (!id || id.startsWith("custom-")) return null;
  if (typeof window !== "undefined" && window.malikDesktop) {
    return `/__gym_media/clip/${encodeURIComponent(id)}.mp4`;
  }
  const base = (customBaseUrl || DEFAULT_REMOTE_MEDIA_BASE_URL).trim().replace(/\/+$/, "");
  if (base) {
    return `${base}/clip/${encodeURIComponent(id)}.mp4`;
  }
  return null;
}

export function getExerciseStillUrl(id: string, customBaseUrl?: string): string | null {
  if (!id || id.startsWith("custom-")) return null;
  if (typeof window !== "undefined" && window.malikDesktop) {
    return `/__gym_media/still/${encodeURIComponent(id)}.webp`;
  }
  const base = (customBaseUrl || DEFAULT_REMOTE_MEDIA_BASE_URL).trim().replace(/\/+$/, "");
  if (base) {
    return `${base}/still/${encodeURIComponent(id)}.webp`;
  }
  return null;
}
