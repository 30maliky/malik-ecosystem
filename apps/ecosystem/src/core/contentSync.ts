import { getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  doc,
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
 * Any device -> Firestore: Publishes updated Farsça curriculum to `users/{uid}/content/farsca`.
 */
export async function publishFarscaCurriculumToCloud(curriculum: unknown): Promise<void> {
  if (typeof window === "undefined") return;
  if (!curriculum || typeof curriculum !== "object") return;

  const serialized = JSON.stringify(curriculum);
  const hash = quickHash(serialized);
  const now = new Date().toISOString();

  await idbWriteAppData(CONTENT_CACHE_APP, "farsca", {
    curriculum,
    updatedAt: now
  }).catch(() => undefined);

  const ctx = getActiveFirestoreAndUid();
  if (!ctx) return;

  try {
    const prevHash = await idbGetPref<string>("cloud-content-hash-farsca").catch(() => null);
    if (prevHash === hash) return;

    await setDoc(doc(ctx.db, "users", ctx.uid, "content", "farsca"), {
      curriculum: stripUndefined(curriculum),
      hash,
      updatedAt: now
    });
    await idbSetPref("cloud-content-hash-farsca", hash).catch(() => undefined);
    await idbSetPref("cloud-content-seen-farsca", hash).catch(() => undefined);
  } catch {
    // Non-fatal offline
  }
}

/**
 * All devices -> Firestore: Listens to `users/{uid}/content/farsca`
 * in real time, caches updates to IndexedDB, and notifies the active hub immediately.
 */
export function subscribeCloudHubContent(uid: string | null): () => void {
  if (!uid || typeof window === "undefined") {
    return () => {};
  }

  const app = getApps().find((a) => a.name === FIREBASE_APP_NAME);
  if (!app) return () => {};
  const db = getFirestore(app);
  const unsubs: Unsubscribe[] = [];

  try {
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
            new CustomEvent("malik:cloud-content-updated", {
              detail: { hub: "farsca", curriculum: payload.curriculum }
            })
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
