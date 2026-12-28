import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore
} from "firebase/firestore";
import { getCloudFirestoreContext } from "./cloudSync";

export interface SharedHubConfig {
  hubId: string;
  title: string;
  enabled: boolean;
  allowedEmails: string[];
  updatedAt: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeShareEmail(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned.length > 120 || !EMAIL_RE.test(cleaned)) return null;
  return cleaned;
}

export function normalizeShareEmailList(emails: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of emails) {
    const clean = normalizeShareEmail(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= 50) break;
    }
  }
  return out;
}

/**
 * Queries Firestore `sharedHubs` to find all enabled read-only hubs shared with a guest email.
 * Safe under Firestore rules because the query filters by `enabled == true` and `allowedEmails array-contains email`.
 */
export async function fetchGuestAllowedHubIds(db: Firestore, email: string): Promise<string[]> {
  const cleanEmail = normalizeShareEmail(email);
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, "sharedHubs"),
      where("enabled", "==", true),
      where("allowedEmails", "array-contains", cleanEmail)
    );
    const snap = await getDocs(q);
    const ids: string[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<SharedHubConfig> | undefined;
      const hubId = typeof data?.hubId === "string" && data.hubId ? data.hubId : docSnap.id;
      if (hubId && !ids.includes(hubId)) ids.push(hubId);
    });
    return ids;
  } catch {
    return [];
  }
}

export async function loadSharedHubConfig(hubId: string, defaultTitle: string): Promise<SharedHubConfig> {
  const fallback: SharedHubConfig = {
    hubId,
    title: defaultTitle,
    enabled: false,
    allowedEmails: [],
    updatedAt: ""
  };
  const ctx = getCloudFirestoreContext();
  if (!ctx) return fallback;
  try {
    const snap = await getDoc(doc(ctx.db, "sharedHubs", hubId));
    if (!snap.exists()) return fallback;
    const data = snap.data() as Partial<SharedHubConfig>;
    return {
      hubId,
      title: typeof data.title === "string" && data.title ? data.title : defaultTitle,
      enabled: Boolean(data.enabled),
      allowedEmails: Array.isArray(data.allowedEmails)
        ? normalizeShareEmailList(data.allowedEmails.map(String))
        : [],
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : ""
    };
  } catch {
    return fallback;
  }
}

export async function saveSharedHubConfig(config: {
  hubId: string;
  title: string;
  enabled: boolean;
  allowedEmails: string[];
}): Promise<{ ok: boolean; config?: SharedHubConfig; error?: string }> {
  const ctx = getCloudFirestoreContext();
  if (!ctx) {
    return { ok: false, error: "Bulut bağlantısı hazır değil." };
  }

  const next: SharedHubConfig = {
    hubId: config.hubId,
    title: config.title.trim() || config.hubId,
    enabled: Boolean(config.enabled),
    allowedEmails: normalizeShareEmailList(config.allowedEmails),
    updatedAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(ctx.db, "sharedHubs", config.hubId), next, { merge: false });
    return { ok: true, config: next };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Paylaşım ayarları kaydedilemedi."
    };
  }
}
