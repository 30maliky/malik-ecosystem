import { useSyncExternalStore } from "react";
import { ecosystemServices } from "../../core/services";
import { getCachedCatalogue, loadGymCatalogue } from "./catalogue";
import type {
  GymActiveSession,
  GymBodyEntry,
  GymExerciseRaw,
  GymPersistedData,
  GymProgressPhoto,
  GymRoutine,
  GymSettings,
  GymWorkoutLog
} from "./types";

const STORAGE_APP_ID = "gym";
const STORAGE_KEY = "state";
const PHOTOS_IDB_NAME = "malik-gym-photos";
const PHOTOS_IDB_STORE = "photos";

function openPhotosDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PHOTOS_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(PHOTOS_IDB_STORE)) {
        req.result.createObjectStore(PHOTOS_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function defaultGymSettings(): GymSettings {
  return {
    weeklyGoal: 4,
    defaultRestSec: 90,
    weightUnit: "kg",
    mediaBaseUrl: "",
    bodySilhouette: "male",
    restSound: true,
    restVibrate: true,
    workoutViewMode: "focus",
    barWeightKg: 20
  };
}

export function defaultGymData(): GymPersistedData {
  return {
    routines: [],
    workouts: [],
    customExercises: [],
    bodyEntries: [],
    activeSession: null,
    settings: defaultGymSettings(),
    updatedAt: new Date(0).toISOString()
  };
}

function normalizeGymData(raw: unknown): GymPersistedData {
  const base = defaultGymData();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<GymPersistedData>;
  return {
    routines: Array.isArray(obj.routines) ? obj.routines : [],
    workouts: Array.isArray(obj.workouts) ? obj.workouts : [],
    customExercises: Array.isArray(obj.customExercises) ? obj.customExercises : [],
    bodyEntries: Array.isArray(obj.bodyEntries) ? obj.bodyEntries : [],
    activeSession: obj.activeSession ?? null,
    settings: {
      ...defaultGymSettings(),
      ...(obj.settings && typeof obj.settings === "object" ? obj.settings : {})
    },
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : base.updatedAt
  };
}

export interface GymStoreState {
  ready: boolean;
  catalogueReady: boolean;
  catalogueCount: number;
  data: GymPersistedData;
}

let storeState: GymStoreState = {
  ready: false,
  catalogueReady: getCachedCatalogue().length > 0,
  catalogueCount: getCachedCatalogue().length,
  data: defaultGymData()
};

const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function setState(patch: Partial<GymStoreState>) {
  storeState = { ...storeState, ...patch };
  emit();
}

let initialized = false;
let cloudListenerBound = false;

async function reloadFromDb() {
  const saved = await ecosystemServices.storage
    .read<GymPersistedData>(STORAGE_APP_ID, STORAGE_KEY)
    .catch(() => null);
  setState({
    ready: true,
    data: normalizeGymData(saved)
  });
}

export async function ensureGymInitialized(): Promise<void> {
  if (!cloudListenerBound && typeof window !== "undefined") {
    cloudListenerBound = true;
    window.addEventListener("malik:cloud-sync-applied", () => {
      void reloadFromDb();
    });
  }

  if (!storeState.catalogueReady) {
    void loadGymCatalogue().then((items) => {
      setState({
        catalogueReady: true,
        catalogueCount: items.length
      });
    });
  }

  if (initialized) return;
  initialized = true;
  await reloadFromDb();
}

async function persistData(next: GymPersistedData) {
  const stamped: GymPersistedData = {
    ...next,
    updatedAt: new Date().toISOString()
  };
  setState({ data: stamped });
  await ecosystemServices.storage
    .write(STORAGE_APP_ID, STORAGE_KEY, stamped)
    .catch((err: unknown) => console.warn("[gym] persist failed:", err));
}

export function subscribeGym(listener: () => void): () => void {
  listeners.add(listener);
  void ensureGymInitialized();
  return () => listeners.delete(listener);
}

export function getGymSnapshot(): GymStoreState {
  return storeState;
}

export function useGymStore(): GymStoreState {
  return useSyncExternalStore(subscribeGym, getGymSnapshot, getGymSnapshot);
}

export const gymActions = {
  async saveRoutine(routine: GymRoutine) {
    const cur = storeState.data;
    const exists = cur.routines.some((r) => r.id === routine.id);
    const routines = exists
      ? cur.routines.map((r) => (r.id === routine.id ? routine : r))
      : [routine, ...cur.routines];
    await persistData({ ...cur, routines });
  },

  async deleteRoutine(routineId: string) {
    const cur = storeState.data;
    await persistData({
      ...cur,
      routines: cur.routines.filter((r) => r.id !== routineId)
    });
  },

  async addCustomExercise(exercise: GymExerciseRaw) {
    const cur = storeState.data;
    const next = [exercise, ...cur.customExercises.filter((e) => e.id !== exercise.id)];
    await persistData({ ...cur, customExercises: next });
  },

  async deleteCustomExercise(exerciseId: string) {
    const cur = storeState.data;
    await persistData({
      ...cur,
      customExercises: cur.customExercises.filter((e) => e.id !== exerciseId)
    });
  },

  async setActiveSession(session: GymActiveSession | null) {
    const cur = storeState.data;
    await persistData({ ...cur, activeSession: session });
  },

  async finishWorkout(log: GymWorkoutLog) {
    const cur = storeState.data;
    await persistData({
      ...cur,
      activeSession: null,
      workouts: [log, ...cur.workouts]
    });
  },

  async deleteWorkout(workoutId: string) {
    const cur = storeState.data;
    await persistData({
      ...cur,
      workouts: cur.workouts.filter((w) => w.id !== workoutId)
    });
  },

  async addBodyEntry(entry: GymBodyEntry) {
    const cur = storeState.data;
    const next = [entry, ...cur.bodyEntries.filter((b) => b.id !== entry.id)].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    await persistData({ ...cur, bodyEntries: next });
  },

  async deleteBodyEntry(entryId: string) {
    const cur = storeState.data;
    await persistData({
      ...cur,
      bodyEntries: cur.bodyEntries.filter((b) => b.id !== entryId)
    });
  },

  async updateSettings(partial: Partial<GymSettings>) {
    const cur = storeState.data;
    await persistData({
      ...cur,
      settings: { ...cur.settings, ...partial }
    });
  },

  async loadPhotos(): Promise<GymProgressPhoto[]> {
    try {
      const db = await openPhotosDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(PHOTOS_IDB_STORE, "readonly");
        const req = tx.objectStore(PHOTOS_IDB_STORE).get("list");
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  },

  async savePhotos(photos: GymProgressPhoto[]): Promise<void> {
    try {
      const db = await openPhotosDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(PHOTOS_IDB_STORE, "readwrite");
        tx.objectStore(PHOTOS_IDB_STORE).put(photos, "list");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err: unknown) {
      console.warn("[gym] photos persist failed:", err);
    }
  }
};
