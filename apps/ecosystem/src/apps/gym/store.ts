import { useSyncExternalStore } from "react";
import { asSafeNumber, defineVersionedSchema } from "@malik/shared";
import { collection, deleteDoc, doc, getDocs, setDoc } from "firebase/firestore";
import { getCloudFirestoreContext } from "../../core/cloudSync";
import { ecosystemServices } from "../../core/services";
import { getCachedCatalogue, loadGymCatalogue, subscribeGymCatalogue } from "./catalogue";
import { cloneTemplateToRoutine, STARTER_ROUTINES } from "./starterRoutines";
import type {
  GymActiveSession,
  GymBodyEntry,
  GymExerciseRaw,
  GymPersistedData,
  GymProgressPhoto,
  GymRoutine,
  GymSettings,
  GymWeekdayKey,
  GymWeeklyPlan,
  GymWorkoutLog
} from "./types";

const STORAGE_APP_ID = "gym";
const STORAGE_KEY = "state";
const PHOTOS_IDB_NAME = "malik-gym-photos";
const PHOTOS_IDB_STORE = "photos";

let photosDbPromise: Promise<IDBDatabase> | null = null;

function openPhotosDb(): Promise<IDBDatabase> {
  if (photosDbPromise) return photosDbPromise;
  photosDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(PHOTOS_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(PHOTOS_IDB_STORE)) {
        req.result.createObjectStore(PHOTOS_IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        photosDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      photosDbPromise = null;
      reject(req.error);
    };
  });
  return photosDbPromise;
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
    barWeightKg: 20
  };
}

export function defaultWeeklyPlan(): GymWeeklyPlan {
  return {
    mon: [],
    tue: [],
    wed: [],
    thu: [],
    fri: [],
    sat: [],
    sun: []
  };
}

function createSeededStarterRoutines(): GymRoutine[] {
  return STARTER_ROUTINES.map((tpl) => ({
    ...cloneTemplateToRoutine(tpl),
    id: tpl.id
  }));
}

export function defaultGymData(): GymPersistedData {
  return {
    schemaVersion: 2,
    routines: createSeededStarterRoutines(),
    templatesSeeded: true,
    weeklyPlan: defaultWeeklyPlan(),
    workouts: [],
    customExercises: [],
    bodyEntries: [],
    activeSession: null,
    settings: defaultGymSettings(),
    updatedAt: new Date(0).toISOString()
  };
}

const gymDataSchema = defineVersionedSchema<GymPersistedData>({
  currentVersion: 2,
  fallback: defaultGymData,
  parse(raw) {
    const obj = raw as Partial<GymPersistedData>;
    const rawPlan =
      obj.weeklyPlan && typeof obj.weeklyPlan === "object"
        ? (obj.weeklyPlan as Record<string, unknown>)
        : {};
    const normalizedPlan = defaultWeeklyPlan();
    for (const key of Object.keys(normalizedPlan) as GymWeekdayKey[]) {
      const val = rawPlan[key];
      if (Array.isArray(val)) {
        normalizedPlan[key] = Array.from(
          new Set(val.filter((x): x is string => typeof x === "string" && x.length > 0))
        );
      } else if (typeof val === "string" && val.length > 0) {
        normalizedPlan[key] = [val];
      }
    }
    const existingRoutines = Array.isArray(obj.routines)
      ? obj.routines.filter((r) => r && typeof r === "object" && r.id !== "tpl-5x5")
      : [];
    // One-time seamless migration: if user has never had starter templates seeded and has 0 routines, seed them
    const shouldSeed = !obj.templatesSeeded && existingRoutines.length === 0;
    const rawSettings = obj.settings && typeof obj.settings === "object" ? obj.settings : undefined;
    const defaultSettings = defaultGymSettings();
    return {
      schemaVersion: 2,
      routines: shouldSeed ? createSeededStarterRoutines() : existingRoutines,
      templatesSeeded: true,
      weeklyPlan: normalizedPlan,
      workouts: Array.isArray(obj.workouts) ? obj.workouts : [],
      customExercises: Array.isArray(obj.customExercises) ? obj.customExercises : [],
      bodyEntries: Array.isArray(obj.bodyEntries) ? obj.bodyEntries : [],
      activeSession: obj.activeSession ?? null,
      settings: {
        ...defaultSettings,
        ...(rawSettings ?? {}),
        weeklyGoal: asSafeNumber(rawSettings?.weeklyGoal, defaultSettings.weeklyGoal, { min: 1, max: 14, integer: true }),
        defaultRestSec: asSafeNumber(rawSettings?.defaultRestSec, defaultSettings.defaultRestSec, { min: 10, max: 600, integer: true }),
        weightUnit: rawSettings?.weightUnit === "lb" ? "lb" : "kg",
        mediaBaseUrl: typeof rawSettings?.mediaBaseUrl === "string" ? rawSettings.mediaBaseUrl : ""
      },
      updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString()
    };
  }
});

function normalizeGymData(raw: unknown): GymPersistedData {
  return gymDataSchema.decode(raw);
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
let catalogueListenerBound = false;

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
    const handleCloudUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ appId?: string; key?: string }>).detail;
      if (!detail?.appId || detail.appId === STORAGE_APP_ID) {
        void reloadFromDb();
      }
    };
    window.addEventListener("malik:cloud-data-updated", handleCloudUpdate);
    window.addEventListener("malik:cloud-sync-applied", handleCloudUpdate);
  }

  if (!catalogueListenerBound) {
    catalogueListenerBound = true;
    subscribeGymCatalogue(() => {
      const items = getCachedCatalogue();
      setState({
        catalogueReady: items.length > 0,
        catalogueCount: items.length
      });
    });
  }

  if (storeState.catalogueCount === 0) {
    void loadGymCatalogue().then((items) => {
      setState({
        catalogueReady: items.length > 0,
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
    const nextPlan: GymWeeklyPlan = defaultWeeklyPlan();
    (Object.keys(nextPlan) as GymWeekdayKey[]).forEach((k) => {
      nextPlan[k] = (cur.weeklyPlan[k] ?? []).filter((id) => id !== routineId);
    });
    await persistData({
      ...cur,
      routines: cur.routines.filter((r) => r.id !== routineId),
      weeklyPlan: nextPlan
    });
  },

  async setDayPlan(day: GymWeekdayKey, routineIds: string[]) {
    const cur = storeState.data;
    const cleaned = Array.from(new Set(routineIds.filter(Boolean)));
    const nextPlan: GymWeeklyPlan = { ...cur.weeklyPlan, [day]: cleaned };
    const activeDays = Object.values(nextPlan).filter((ids) => ids.length > 0).length;
    await persistData({
      ...cur,
      weeklyPlan: nextPlan,
      settings: {
        ...cur.settings,
        ...(activeDays > 0 ? { weeklyGoal: activeDays } : {})
      }
    });
  },

  async setWeeklyPlan(plan: GymWeeklyPlan, nextRoutines?: GymRoutine[]) {
    const cur = storeState.data;
    const activeDays = Object.values(plan).filter((ids) => ids.length > 0).length;
    await persistData({
      ...cur,
      routines: nextRoutines ?? cur.routines,
      templatesSeeded: true,
      weeklyPlan: plan,
      settings: {
        ...cur.settings,
        ...(activeDays > 0 ? { weeklyGoal: activeDays } : {})
      }
    });
  },

  async restoreStarterTemplates() {
    const cur = storeState.data;
    const existingNames = new Set(cur.routines.map((r) => r.name));
    const missing = createSeededStarterRoutines().filter((r) => !existingNames.has(r.name));
    if (missing.length === 0) return;
    await persistData({
      ...cur,
      routines: [...cur.routines, ...missing],
      templatesSeeded: true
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
    let localList: GymProgressPhoto[] = [];
    try {
      const db = await openPhotosDb();
      localList = await new Promise((resolve) => {
        const tx = db.transaction(PHOTOS_IDB_STORE, "readonly");
        const req = tx.objectStore(PHOTOS_IDB_STORE).get("list");
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
    } catch {
      localList = [];
    }

    const cloud = getCloudFirestoreContext();
    if (!cloud) return localList;

    try {
      const snap = await getDocs(collection(cloud.db, "users", cloud.uid, "gymPhotos"));
      const merged = new Map<string, GymProgressPhoto>();
      for (const item of localList) merged.set(item.id, item);
      snap.forEach((d) => {
        const val = d.data() as GymProgressPhoto | undefined;
        if (val?.id && val?.dataUrl) {
          merged.set(val.id, val);
        }
      });
      const result = Array.from(merged.values()).sort((a, b) => b.date.localeCompare(a.date));
      // Persist merged set back to local IndexedDB
      if (result.length !== localList.length) {
        await gymActions.savePhotosLocal(result);
      }
      return result;
    } catch (err) {
      console.warn("[gym] cloud photo load failed:", err);
      return localList;
    }
  },

  async savePhotosLocal(photos: GymProgressPhoto[]): Promise<void> {
    try {
      const db = await openPhotosDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(PHOTOS_IDB_STORE, "readwrite");
        tx.objectStore(PHOTOS_IDB_STORE).put(photos, "list");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err: unknown) {
      console.warn("[gym] photos local persist failed:", err);
    }
  },

  async addPhoto(photo: GymProgressPhoto, currentList: GymProgressPhoto[]): Promise<GymProgressPhoto[]> {
    const next = [photo, ...currentList.filter((p) => p.id !== photo.id)].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    await gymActions.savePhotosLocal(next);
    const cloud = getCloudFirestoreContext();
    if (cloud) {
      const clean: Record<string, unknown> = {
        id: photo.id,
        date: photo.date,
        dataUrl: photo.dataUrl
      };
      if (photo.weightKg !== undefined) clean.weightKg = photo.weightKg;
      if (photo.label) clean.label = photo.label;
      if (photo.note) clean.note = photo.note;
      void setDoc(doc(cloud.db, "users", cloud.uid, "gymPhotos", photo.id), clean).catch((err) =>
        console.warn("[gym] cloud photo upload failed:", err)
      );
    }
    return next;
  },

  async deletePhoto(photoId: string, currentList: GymProgressPhoto[]): Promise<GymProgressPhoto[]> {
    const next = currentList.filter((p) => p.id !== photoId);
    await gymActions.savePhotosLocal(next);
    const cloud = getCloudFirestoreContext();
    if (cloud) {
      void deleteDoc(doc(cloud.db, "users", cloud.uid, "gymPhotos", photoId)).catch((err) =>
        console.warn("[gym] cloud photo delete failed:", err)
      );
    }
    return next;
  }
};
