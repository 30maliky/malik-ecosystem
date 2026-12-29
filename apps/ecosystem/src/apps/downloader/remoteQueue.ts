import { getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  limit,
  onSnapshot,
  query,
  setDoc,
  type Firestore,
  type Unsubscribe
} from "firebase/firestore";
import type { DownloadFormat, DownloadJobStatus, DownloadQuality } from "@malik/shared";

const FIREBASE_APP_NAME = "malik-ecosystem";

export interface RemoteDownloadJob {
  id: string;
  url: string;
  title: string;
  platform: string;
  thumbnail?: string;
  format: DownloadFormat;
  quality: DownloadQuality;
  outputDir: string;
  isDriveTarget: boolean;
  subtitles?: boolean;
  status: DownloadJobStatus;
  percent: number;
  speed?: string;
  eta?: string;
  filePath?: string;
  fileSizeBytes?: number;
  driveWebViewLink?: string;
  error?: string;
  requestedBy: "desktop" | "mobile";
  handledBy?: "desktop" | "mobile";
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface DesktopWorkerStatus {
  desktopOnlineAt: number;
  driveReady: boolean;
  driveDir: string;
}

function getActiveFirestoreAndUid(): { db: Firestore; uid: string } | null {
  const app = getApps().find((a) => a.name === FIREBASE_APP_NAME);
  if (!app) return null;
  const auth = getAuth(app);
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  return { db: getFirestore(app), uid };
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function upsertRemoteDownloadJob(job: RemoteDownloadJob): Promise<boolean> {
  const ctx = getActiveFirestoreAndUid();
  if (!ctx) return false;
  try {
    await setDoc(
      doc(ctx.db, "users", ctx.uid, "downloadQueue", job.id),
      stripUndefined({
        ...job,
        updatedAt: new Date().toISOString()
      }),
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function deleteRemoteDownloadJob(jobId: string): Promise<boolean> {
  const ctx = getActiveFirestoreAndUid();
  if (!ctx) return false;
  try {
    await deleteDoc(doc(ctx.db, "users", ctx.uid, "downloadQueue", jobId));
    return true;
  } catch {
    return false;
  }
}

export async function updateDesktopWorkerHeartbeat(status: {
  driveReady: boolean;
  driveDir: string;
}): Promise<void> {
  const ctx = getActiveFirestoreAndUid();
  if (!ctx) return;
  try {
    await setDoc(
      doc(ctx.db, "users", ctx.uid, "settings", "downloaderWorker"),
      {
        desktopOnlineAt: Date.now(),
        driveReady: status.driveReady,
        driveDir: status.driveDir
      },
      { merge: true }
    );
  } catch {
    // Non-fatal heartbeat failure
  }
}

export function subscribeRemoteDownloader(
  uid: string,
  callbacks: {
    onJobs: (jobs: RemoteDownloadJob[]) => void;
    onWorkerStatus: (status: DesktopWorkerStatus | null) => void;
  }
): Unsubscribe {
  const app = getApps().find((a) => a.name === FIREBASE_APP_NAME);
  if (!app || !uid) return () => undefined;

  const db = getFirestore(app);
  const unsubs: Unsubscribe[] = [];

  try {
    const queueUnsub = onSnapshot(
      query(collection(db, "users", uid, "downloadQueue"), limit(50)),
      (snap) => {
        const list: RemoteDownloadJob[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<RemoteDownloadJob> | undefined;
          if (!data || !data.id || !data.url) return;
          list.push(data as RemoteDownloadJob);
        });
        list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        callbacks.onJobs(list);
      },
      () => {
        // Ignore transient offline errors
      }
    );
    unsubs.push(queueUnsub);
  } catch {
    // Ignore
  }

  try {
    const workerUnsub = onSnapshot(
      doc(db, "users", uid, "settings", "downloaderWorker"),
      (docSnap) => {
        if (!docSnap.exists()) {
          callbacks.onWorkerStatus(null);
          return;
        }
        const data = docSnap.data() as Partial<DesktopWorkerStatus>;
        callbacks.onWorkerStatus({
          desktopOnlineAt: Number(data.desktopOnlineAt || 0),
          driveReady: Boolean(data.driveReady),
          driveDir: String(data.driveDir || "")
        });
      },
      () => {
        // Ignore
      }
    );
    unsubs.push(workerUnsub);
  } catch {
    // Ignore
  }

  return () => {
    for (const u of unsubs) u();
  };
}
