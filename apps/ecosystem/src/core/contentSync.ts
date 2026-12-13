import { getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
  type Firestore,
  type Unsubscribe
} from "firebase/firestore";
import { idbGetPref, idbReadAppData, idbSetPref, idbWriteAppData } from "./idbStorage";

const FIREBASE_APP_NAME = "malik-ecosystem";
const CONTENT_CACHE_APP = "__content";

function getActiveFirestoreAndUid(): { db: Firestore; uid: string } | null {
  const app = getApps().find((a) => a.name === FIREBASE_APP_NAME);
  if (!app) return null;
  const auth = getAuth(app);
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  return { db: getFirestore(app), uid };
}

function quickHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${input.length}:${(h >>> 0).toString(16)}`;
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface CachedFizikContent {
  index: unknown;
  topics: Record<string, unknown>;
  updatedAt: string;
}

export async function readCachedCloudFizik(): Promise<CachedFizikContent | null> {
  try {
    const cached = await idbReadAppData<CachedFizikContent>(CONTENT_CACHE_APP, "fizik");
    if (cached && cached.topics && Object.keys(cached.topics).length > 0) {
      return cached;
    }
  } catch {
    // ignore cache errors
  }
  return null;
}

export async function readCachedCloudFarsca(): Promise<unknown | null> {
  try {
    const cached = await idbReadAppData<{ curriculum?: unknown }>(CONTENT_CACHE_APP, "farsca");
    if (cached?.curriculum) return cached.curriculum;
  } catch {
    // ignore cache errors
  }
  return null;
}

/**
 * Desktop -> Firestore: Publishes live local Fizik topics & index when changed.
 * Each topic is stored in its own document under `users/{uid}/content/fizik/topics/{topicId}`
 * to stay comfortably below Firestore's 1 MB per-document limit.
 */
export async function publishFizikContentToCloud(
  index: unknown,
  topics: Record<string, unknown>
): Promise<void> {
  if (typeof window === "undefined" || !window.malikDesktop) return;
  const topicIds = Object.keys(topics);
  if (topicIds.length === 0) return;

  const ctx = getActiveFirestoreAndUid();
  if (!ctx) return;

  try {
    const serialized = JSON.stringify({ index, topics });
    const hash = quickHash(serialized);
    const prevHash = await idbGetPref<string>("cloud-content-hash-fizik").catch(() => null);
    if (prevHash === hash) return;

    const now = new Date().toISOString();
    await Promise.all(
      topicIds.map((topicId) =>
        setDoc(doc(ctx.db, "users", ctx.uid, "content", "fizik", "topics", topicId), {
          topic: stripUndefined(topics[topicId]),
          updatedAt: now
        })
      )
    );
    await setDoc(doc(ctx.db, "users", ctx.uid, "content", "fizik"), {
      index: stripUndefined(index),
      topicIds,
      hash,
      updatedAt: now
    });
    await idbSetPref("cloud-content-hash-fizik", hash).catch(() => undefined);
  } catch {
    // Non-fatal: desktop stays usable offline and retries on next load/change
  }
}

/**
 * Desktop -> Firestore: Publishes live local Farsça curriculum.json when changed.
 */
export async function publishFarscaCurriculumToCloud(curriculum: unknown): Promise<void> {
  if (typeof window === "undefined" || !window.malikDesktop) return;
  if (!curriculum || typeof curriculum !== "object") return;

  const ctx = getActiveFirestoreAndUid();
  if (!ctx) return;

  try {
    const serialized = JSON.stringify(curriculum);
    const hash = quickHash(serialized);
    const prevHash = await idbGetPref<string>("cloud-content-hash-farsca").catch(() => null);
    if (prevHash === hash) return;

    const now = new Date().toISOString();
    await setDoc(doc(ctx.db, "users", ctx.uid, "content", "farsca"), {
      curriculum: stripUndefined(curriculum),
      hash,
      updatedAt: now
    });
    await idbSetPref("cloud-content-hash-farsca", hash).catch(() => undefined);
  } catch {
    // Non-fatal offline
  }
}

/**
 * Mobile/Web -> Firestore: Listens to `users/{uid}/content/fizik` and `users/{uid}/content/farsca`
 * in real time, caches updates to IndexedDB, and notifies the active hubs immediately.
 */
export function subscribeCloudHubContent(uid: string | null): () => void {
  if (!uid || typeof window === "undefined" || window.malikDesktop) {
    return () => {};
  }

  const app = getApps().find((a) => a.name === FIREBASE_APP_NAME);
  if (!app) return () => {};
  const db = getFirestore(app);
  const unsubs: Unsubscribe[] = [];

  try {
    const fizikUnsub = onSnapshot(
      doc(db, "users", uid, "content", "fizik"),
      (snap) => {
        if (!snap.exists()) return;
        const meta = snap.data() as { index?: unknown; hash?: string; updatedAt?: string };
        void (async () => {
          const prevHash = await idbGetPref<string>("cloud-content-seen-fizik").catch(() => null);
          if (meta.hash && prevHash === meta.hash) return;

          const topicsSnap = await getDocs(collection(db, "users", uid, "content", "fizik", "topics"));
          const topics: Record<string, unknown> = {};
          topicsSnap.forEach((docSnap) => {
            const payload = docSnap.data() as { topic?: unknown };
            if (payload?.topic) {
              topics[docSnap.id] = payload.topic;
            }
          });
          if (Object.keys(topics).length === 0) return;

          await idbWriteAppData(CONTENT_CACHE_APP, "fizik", {
            index: meta.index ?? null,
            topics,
            updatedAt: meta.updatedAt ?? new Date().toISOString()
          });
          if (meta.hash) {
            await idbSetPref("cloud-content-seen-fizik", meta.hash).catch(() => undefined);
          }
          window.dispatchEvent(
            new CustomEvent("malik:cloud-content-updated", { detail: { hub: "fizik" } })
          );
        })().catch(() => undefined);
      },
      () => undefined
    );
    unsubs.push(fizikUnsub);

    const farscaUnsub = onSnapshot(
      doc(db, "users", uid, "content", "farsca"),
      (snap) => {
        if (!snap.exists()) return;
        const payload = snap.data() as { curriculum?: unknown; hash?: string; updatedAt?: string };
        if (!payload?.curriculum) return;
        void (async () => {
          const prevHash = await idbGetPref<string>("cloud-content-seen-farsca").catch(() => null);
          if (payload.hash && prevHash === payload.hash) return;

          await idbWriteAppData(CONTENT_CACHE_APP, "farsca", {
            curriculum: payload.curriculum,
            updatedAt: payload.updatedAt ?? new Date().toISOString()
          });
          if (payload.hash) {
            await idbSetPref("cloud-content-seen-farsca", payload.hash).catch(() => undefined);
          }
          window.dispatchEvent(
            new CustomEvent("malik:cloud-content-updated", { detail: { hub: "farsca" } })
          );
        })().catch(() => undefined);
      },
      () => undefined
    );
    unsubs.push(farscaUnsub);
  } catch {
    // Ignore listener setup errors when offline
  }

  return () => {
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
  };
}
