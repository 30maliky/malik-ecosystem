import { Capacitor, CapacitorHttp } from "@capacitor/core";

export interface ReleaseRegistryOta {
  version: string;
  url: string;
  sha256?: string;
  releasedAt?: string;
  notes?: string;
}

export interface ReleaseRegistryDesktop {
  version: string;
  url: string;
  sha256?: string;
}

export interface ReleaseRegistryAndroid {
  version: string;
  nativeShellVersion: number;
  url: string;
  sha256?: string;
}

export interface ReleaseRegistryHistoryItem {
  version: string;
  kind: "ota" | "release";
  date: string;
  notes: string;
}

export interface ReleaseRegistry {
  latestVersion: string;
  ota: ReleaseRegistryOta;
  desktop?: ReleaseRegistryDesktop;
  android?: ReleaseRegistryAndroid;
  history: ReleaseRegistryHistoryItem[];
}

export const DEFAULT_REGISTRY_URLS = [
  "https://raw.githubusercontent.com/30maliky/malik-ecosystem/ota-data/registry.json",
  "https://cdn.jsdelivr.net/gh/30maliky/malik-ecosystem@ota-data/registry.json"
] as const;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache"
};

function appendCacheBust(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.set("t", String(Date.now()));
    return parsed.toString();
  } catch {
    const sep = rawUrl.includes("?") ? "&" : "?";
    return `${rawUrl}${sep}t=${Date.now()}`;
  }
}

export function normalizeHistoryDate(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const isoMatch = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]} ${isoMatch[2]}`;
  }
  return trimmed;
}

export function parseReleaseRegistry(raw: unknown): ReleaseRegistry | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.latestVersion !== "string" || !obj.latestVersion.trim()) return null;

  const rawOta = obj.ota as Record<string, unknown> | undefined;
  if (
    !rawOta ||
    typeof rawOta !== "object" ||
    typeof rawOta.version !== "string" ||
    !rawOta.version.trim() ||
    typeof rawOta.url !== "string" ||
    !rawOta.url.trim()
  ) {
    return null;
  }

  const ota: ReleaseRegistryOta = {
    version: rawOta.version.trim(),
    url: rawOta.url.trim(),
    sha256: typeof rawOta.sha256 === "string" && rawOta.sha256.trim() ? rawOta.sha256.trim() : undefined,
    releasedAt: typeof rawOta.releasedAt === "string" && rawOta.releasedAt.trim() ? rawOta.releasedAt.trim() : undefined,
    notes: typeof rawOta.notes === "string" && rawOta.notes.trim() ? rawOta.notes.trim() : undefined
  };

  let desktop: ReleaseRegistryDesktop | undefined;
  const rawDesktop = obj.desktop as Record<string, unknown> | undefined;
  if (
    rawDesktop &&
    typeof rawDesktop === "object" &&
    typeof rawDesktop.version === "string" &&
    typeof rawDesktop.url === "string"
  ) {
    desktop = {
      version: rawDesktop.version.trim(),
      url: rawDesktop.url.trim(),
      sha256: typeof rawDesktop.sha256 === "string" && rawDesktop.sha256.trim() ? rawDesktop.sha256.trim() : undefined
    };
  }

  let android: ReleaseRegistryAndroid | undefined;
  const rawAndroid = obj.android as Record<string, unknown> | undefined;
  if (
    rawAndroid &&
    typeof rawAndroid === "object" &&
    typeof rawAndroid.version === "string" &&
    typeof rawAndroid.nativeShellVersion === "number" &&
    typeof rawAndroid.url === "string"
  ) {
    android = {
      version: rawAndroid.version.trim(),
      nativeShellVersion: rawAndroid.nativeShellVersion,
      url: rawAndroid.url.trim(),
      sha256: typeof rawAndroid.sha256 === "string" && rawAndroid.sha256.trim() ? rawAndroid.sha256.trim() : undefined
    };
  }

  const history: ReleaseRegistryHistoryItem[] = [];
  if (Array.isArray(obj.history)) {
    for (const entry of obj.history) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      if (typeof item.version !== "string" || !item.version.trim()) continue;
      const rawKind =
        typeof item.kind === "string" && item.kind.trim()
          ? item.kind
          : typeof item.channel === "string"
            ? item.channel
            : "";
      const dateSource =
        typeof item.date === "string" && item.date.trim() ? item.date : item.releasedAt;
      history.push({
        version: item.version.trim(),
        kind: rawKind.trim().toLowerCase() === "release" ? "release" : "ota",
        date: normalizeHistoryDate(dateSource),
        notes: typeof item.notes === "string" ? item.notes.trim() : ""
      });
    }
  }

  return {
    latestVersion: obj.latestVersion.trim(),
    ota,
    desktop,
    android,
    history
  };
}

async function fetchRegistryFromUrl(url: string, timeoutMs: number): Promise<ReleaseRegistry | null> {
  const bustedUrl = appendCacheBust(url);

  if (Capacitor.isNativePlatform()) {
    const res = await Promise.race([
      CapacitorHttp.get({ url: bustedUrl, headers: NO_CACHE_HEADERS }),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error("Registry timeout")), timeoutMs)
      )
    ]);
    if (res.status < 200 || res.status >= 300) return null;
    const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    return parseReleaseRegistry(data);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(bustedUrl, {
      cache: "no-store",
      signal: controller.signal
    });
    if (!resp.ok) return null;
    const data: unknown = await resp.json();
    return parseReleaseRegistry(data);
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchReleaseRegistry(timeoutMs = 8_000): Promise<ReleaseRegistry | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return null;
  }

  const customUrl = (import.meta.env.VITE_RELEASE_REGISTRY_URL ?? "").trim();
  const urls = customUrl ? [customUrl, ...DEFAULT_REGISTRY_URLS] : [...DEFAULT_REGISTRY_URLS];

  // Try primary authoritative source (raw.githubusercontent.com) first so a faster
  // stale CDN mirror (jsDelivr) can never win a race and hide a freshly published OTA.
  for (const url of urls) {
    try {
      const parsed = await fetchRegistryFromUrl(url, timeoutMs);
      if (parsed) return parsed;
    } catch {
      // fall back to next mirror
    }
  }
  return null;
}
