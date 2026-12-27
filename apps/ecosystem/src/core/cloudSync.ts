import { useSyncExternalStore } from "react";
import { isAuthorizedEcosystemEmail } from "@malik/shared";
import { deleteApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type Auth,
  type Unsubscribe as AuthUnsubscribe,
  type User
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  type Firestore,
  type Unsubscribe as FirestoreUnsubscribe
} from "firebase/firestore";
import { getAllApps } from "./registry";
import {
  idbGetPref,
  idbListAppData,
  idbReadAppData,
  idbSetPref,
  idbWriteAppData
} from "./idbStorage";

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export type CloudSyncStatus =
  | "unconfigured"
  | "signed_out"
  | "connecting"
  | "syncing"
  | "synced"
  | "error";

export interface CloudSyncState {
  authReady: boolean;
  configured: boolean;
  configSource: "env" | "local" | "none";
  projectId: string | null;
  status: CloudSyncStatus;
  userEmail: string | null;
  userName: string | null;
  userPhotoUrl: string | null;
  userUid: string | null;
  lastSyncedAt: string | null;
  syncedCount: number;
  error: string | null;
}

const FIREBASE_APP_NAME = "malik-ecosystem";

const SYNCABLE_PREFS = new Set([
  "theme",
  "custom-shortcuts"
]);

const PREF_FIREBASE_CONFIG = "firebase-config";
const PREF_DEVICE_ID = "cloud-sync-device-id";
const PREF_TIMESTAMPS = "cloud-pref-timestamps";
const PREF_PENDING_HUB_WRITES = "cloud-pending-hub-writes";
const PREF_PENDING_PREF_WRITES = "cloud-pending-pref-writes";
const PREF_DELETE_TOMBSTONES = "cloud-delete-tombstones";

const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function isLocalOnlyCacheKey(key: string): boolean {
  return (
    key.includes("_cache_v") ||
    key.startsWith("catalogue_cache") ||
    key.startsWith("curriculum_cache")
  );
}

let state: CloudSyncState = {
  authReady: false,
  configured: false,
  configSource: "none",
  projectId: null,
  status: "unconfigured",
  userEmail: null,
  userName: null,
  userPhotoUrl: null,
  userUid: null,
  lastSyncedAt: null,
  syncedCount: 0,
  error: null
};

const listeners = new Set<() => void>();
let initialized = false;
let lifecycleListenersBound = false;
let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let authUnsub: AuthUnsubscribe | null = null;
let hubsUnsub: FirestoreUnsubscribe | null = null;
let settingsUnsub: FirestoreUnsubscribe | null = null;
let currentUser: User | null = null;
let localDeviceId = "";
const applyingRemoteKeys = new Set<string>();
let lastResumeSyncAt = 0;
let offlineStateHydrated = false;
let remoteApplyChain: Promise<void> = Promise.resolve();

interface PendingHubWrite {
  appId: string;
  key: string;
  data?: unknown;
  deleted?: boolean;
  updatedAt: number;
}

const pendingHubWrites = new Map<string, PendingHubWrite>();
const pendingPrefWrites = new Map<string, { value: unknown; updatedAt: number }>();
const deleteTombstones = new Map<string, number>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(patch: Partial<CloudSyncState>) {
  state = { ...state, ...patch };
  emit();
}

async function withRemoteApply<T>(scopeKey: string, fn: () => Promise<T>): Promise<T> {
  applyingRemoteKeys.add(scopeKey);
  try {
    return await fn();
  } finally {
    applyingRemoteKeys.delete(scopeKey);
  }
}

function enqueueRemoteApply(task: () => Promise<void>): void {
  remoteApplyChain = remoteApplyChain
    .then(task)
    .catch((err) => {
      setState({
        status: "error",
        error: err instanceof Error ? err.message : "Gerçek zamanlı senkronizasyon hatası."
      });
    });
}

function persistPendingHubWrites(): void {
  const payload = Object.fromEntries(pendingHubWrites.entries());
  void localSetPref(PREF_PENDING_HUB_WRITES, payload).catch(() => undefined);
}

function persistPendingPrefWrites(): void {
  const payload = Object.fromEntries(pendingPrefWrites.entries());
  void localSetPref(PREF_PENDING_PREF_WRITES, payload).catch(() => undefined);
}

function persistDeleteTombstones(): void {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  for (const [k, ts] of deleteTombstones.entries()) {
    if (ts < cutoff) deleteTombstones.delete(k);
  }
  const payload = Object.fromEntries(deleteTombstones.entries());
  void localSetPref(PREF_DELETE_TOMBSTONES, payload).catch(() => undefined);
}

async function hydrateOfflineState(): Promise<void> {
  if (offlineStateHydrated) return;
  offlineStateHydrated = true;

  try {
    const savedHubWrites = await localGetPref<Record<string, PendingHubWrite>>(PREF_PENDING_HUB_WRITES);
    if (savedHubWrites && typeof savedHubWrites === "object") {
      for (const [k, entry] of Object.entries(savedHubWrites)) {
        if (!entry || typeof entry !== "object" || typeof entry.appId !== "string" || typeof entry.key !== "string") {
          continue;
        }
        if (isLocalOnlyCacheKey(entry.key)) continue;
        const existing = pendingHubWrites.get(k);
        if (!existing || entry.updatedAt > existing.updatedAt) {
          pendingHubWrites.set(k, entry);
        }
      }
    }

    const savedPrefWrites = await localGetPref<Record<string, { value: unknown; updatedAt: number }>>(
      PREF_PENDING_PREF_WRITES
    );
    if (savedPrefWrites && typeof savedPrefWrites === "object") {
      for (const [k, entry] of Object.entries(savedPrefWrites)) {
        if (!entry || typeof entry !== "object" || !SYNCABLE_PREFS.has(k)) continue;
        const existing = pendingPrefWrites.get(k);
        if (!existing || entry.updatedAt > existing.updatedAt) {
          pendingPrefWrites.set(k, entry);
        }
      }
    }

    const savedTombstones = await localGetPref<Record<string, number>>(PREF_DELETE_TOMBSTONES);
    if (savedTombstones && typeof savedTombstones === "object") {
      const cutoff = Date.now() - TOMBSTONE_TTL_MS;
      for (const [k, ts] of Object.entries(savedTombstones)) {
        if (typeof ts !== "number" || ts < cutoff) continue;
        const existing = deleteTombstones.get(k) ?? 0;
        if (ts > existing) {
          deleteTombstones.set(k, ts);
        }
      }
    }
  } catch {
    // ignore hydration errors
  }
}

/**
 * Recursively strips `undefined` values so Firestore accepts any structured JS object natively.
 */
function sanitizeForFirestore(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = sanitizeForFirestore(v);
  }
  return out;
}

function getEnvFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim();
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() || undefined,
    messagingSenderId:
      (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() || undefined,
    appId
  };
}

export function parseFirebaseConfigInput(input: string): FirebaseWebConfig | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const braceStart = trimmed.indexOf("{");
  const braceEnd = trimmed.lastIndexOf("}");
  if (braceStart === -1 || braceEnd === -1 || braceEnd <= braceStart) {
    return null;
  }

  let candidate = trimmed.slice(braceStart, braceEnd + 1);
  candidate = candidate
    .replace(/\/\/[^\n]*/g, "")
    .replace(/,\s*}/g, "}")
    .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
    .replace(/'([^']*)'/g, '"$1"');

  try {
    const parsed = JSON.parse(candidate) as Partial<FirebaseWebConfig>;
    if (
      typeof parsed.apiKey === "string" &&
      typeof parsed.authDomain === "string" &&
      typeof parsed.projectId === "string" &&
      typeof parsed.appId === "string" &&
      parsed.apiKey.trim() &&
      parsed.projectId.trim()
    ) {
      return {
        apiKey: parsed.apiKey.trim(),
        authDomain: parsed.authDomain.trim(),
        projectId: parsed.projectId.trim(),
        storageBucket: typeof parsed.storageBucket === "string" ? parsed.storageBucket.trim() : undefined,
        messagingSenderId:
          typeof parsed.messagingSenderId === "string" ? parsed.messagingSenderId.trim() : undefined,
        appId: parsed.appId.trim()
      };
    }
  } catch {
    return null;
  }

  return null;
}

// Low-level local cache helpers (bypassing cloudSync push to avoid echo loops)
async function localGetPref<T = unknown>(key: string): Promise<T | null> {
  if (window.malikDesktop?.db) {
    return window.malikDesktop.db.getPref<T>(key);
  }
  return idbGetPref<T>(key);
}

async function localSetPref(key: string, value: unknown): Promise<void> {
  if (window.malikDesktop?.db) {
    await window.malikDesktop.db.setPref(key, value);
    return;
  }
  await idbSetPref(key, value);
}

async function localReadAppData<T = unknown>(appId: string, key: string): Promise<T | null> {
  if (window.malikDesktop?.storage) {
    return window.malikDesktop.storage.read<T>(appId, key);
  }
  return idbReadAppData<T>(appId, key);
}

async function localWriteAppData(appId: string, key: string, data: unknown): Promise<void> {
  if (window.malikDesktop?.storage) {
    await window.malikDesktop.storage.write(appId, key, data);
    return;
  }
  await idbWriteAppData(appId, key, data);
}

async function localListAppData(appId: string) {
  if (window.malikDesktop?.storage) {
    return window.malikDesktop.storage.list(appId);
  }
  return idbListAppData(appId);
}

async function readPrefTimestamps(): Promise<Record<string, number>> {
  const saved = await localGetPref<Record<string, number>>(PREF_TIMESTAMPS);
  return saved && typeof saved === "object" ? { ...saved } : {};
}

async function recordPrefTimestamp(key: string, ts: number): Promise<void> {
  const map = await readPrefTimestamps();
  map[key] = ts;
  await localSetPref(PREF_TIMESTAMPS, map);
}

async function ensureDeviceId(): Promise<string> {
  if (localDeviceId) return localDeviceId;
  const saved = await localGetPref<string>(PREF_DEVICE_ID);
  if (saved && typeof saved === "string") {
    localDeviceId = saved;
    return saved;
  }
  const generated =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  localDeviceId = generated;
  await localSetPref(PREF_DEVICE_ID, generated);
  return generated;
}

function detachRealtimeListeners() {
  if (hubsUnsub) {
    hubsUnsub();
    hubsUnsub = null;
  }
  if (settingsUnsub) {
    settingsUnsub();
    settingsUnsub = null;
  }
}

async function teardownFirebase() {
  detachRealtimeListeners();
  if (authUnsub) {
    authUnsub();
    authUnsub = null;
  }
  currentUser = null;
  firebaseAuth = null;
  firestoreDb = null;
  if (firebaseApp) {
    const prev = firebaseApp;
    firebaseApp = null;
    try {
      await deleteApp(prev);
    } catch {
      // ignore cleanup error
    }
  }
}

interface HubCloudDoc {
  hub?: string;
  entries?: Record<string, unknown>;
  entryTimestamps?: Record<string, number>;
  updatedAt?: number;
  updatedAtIso?: string;
  deviceId?: string;
}

interface SettingsCloudDoc {
  preferences?: Record<string, unknown>;
  timestamps?: Record<string, number>;
  updatedAt?: number;
  updatedAtIso?: string;
  deviceId?: string;
}

/**
 * Ensures the root `users/{uid}` document exists (not italic/ghost in Firestore Console)
 * and migrates any legacy `appData` / `prefs` subcollections into the clean `hubs/{appId}`
 * and `settings/ecosystem` structure.
 */
async function ensureProfileAndMigrateLegacy(db: Firestore, user: User, deviceId: string): Promise<void> {
  const uid = user.uid;
  const nowIso = new Date().toISOString();

  await setDoc(
    doc(db, "users", uid),
    {
      email: user.email ?? null,
      displayName: user.displayName ?? null,
      photoURL: user.photoURL ?? null,
      lastActiveAt: nowIso,
      schemaVersion: 2
    },
    { merge: true }
  );

  // 1. Migrate legacy `users/{uid}/appData` -> `users/{uid}/hubs/{appId}`
  try {
    const legacyAppSnap = await getDocs(collection(db, "users", uid, "appData"));
    if (!legacyAppSnap.empty) {
      const grouped = new Map<
        string,
        { entries: Record<string, unknown>; entryTimestamps: Record<string, number>; maxTs: number }
      >();

      for (const snap of legacyAppSnap.docs) {
        const d = snap.data() as {
          appId?: string;
          key?: string;
          dataJson?: string;
          updatedAt?: number;
        };
        if (d.appId && d.key && typeof d.dataJson === "string") {
          try {
            const parsed = JSON.parse(d.dataJson);
            const ts = typeof d.updatedAt === "number" ? d.updatedAt : Date.now();
            const bucket = grouped.get(d.appId) ?? { entries: {}, entryTimestamps: {}, maxTs: 0 };
            bucket.entries[d.key] = sanitizeForFirestore(parsed);
            bucket.entryTimestamps[d.key] = ts;
            bucket.maxTs = Math.max(bucket.maxTs, ts);
            grouped.set(d.appId, bucket);
          } catch {
            // ignore corrupt legacy doc
          }
        }
      }

      for (const [appId, bucket] of grouped.entries()) {
        await setDoc(
          doc(db, "users", uid, "hubs", appId),
          {
            hub: appId,
            entries: bucket.entries,
            entryTimestamps: bucket.entryTimestamps,
            updatedAt: bucket.maxTs || Date.now(),
            updatedAtIso: new Date(bucket.maxTs || Date.now()).toISOString(),
            deviceId
          },
          { merge: true }
        );
      }

      for (const snap of legacyAppSnap.docs) {
        await deleteDoc(snap.ref).catch(() => undefined);
      }
    }
  } catch {
    // ignore legacy migration error
  }

  // 2. Migrate legacy `users/{uid}/prefs` -> `users/{uid}/settings/ecosystem`
  try {
    const legacyPrefsSnap = await getDocs(collection(db, "users", uid, "prefs"));
    if (!legacyPrefsSnap.empty) {
      const preferences: Record<string, unknown> = {};
      const timestamps: Record<string, number> = {};
      let maxTs = 0;

      for (const snap of legacyPrefsSnap.docs) {
        const d = snap.data() as { key?: string; valueJson?: string; updatedAt?: number };
        if (d.key && SYNCABLE_PREFS.has(d.key) && typeof d.valueJson === "string") {
          try {
            const val = JSON.parse(d.valueJson);
            const ts = typeof d.updatedAt === "number" ? d.updatedAt : Date.now();
            preferences[d.key] = sanitizeForFirestore(val);
            timestamps[d.key] = ts;
            maxTs = Math.max(maxTs, ts);
          } catch {
            // ignore corrupt legacy pref
          }
        }
      }

      if (Object.keys(preferences).length > 0) {
        await setDoc(
          doc(db, "users", uid, "settings", "ecosystem"),
          {
            preferences,
            timestamps,
            updatedAt: maxTs || Date.now(),
            updatedAtIso: new Date(maxTs || Date.now()).toISOString(),
            deviceId
          },
          { merge: true }
        );
      }

      for (const snap of legacyPrefsSnap.docs) {
        await deleteDoc(snap.ref).catch(() => undefined);
      }
    }
  } catch {
    // ignore legacy migration error
  }
}

let syncInFlight: Promise<void> | null = null;
let legacyMigratedUid: string | null = null;

async function performFullTwoWaySync(user: User): Promise<void> {
  if (!firestoreDb) return;
  if (syncInFlight) return syncInFlight;

  const db = firestoreDb;
  const uid = user.uid;

  syncInFlight = (async () => {
    await hydrateOfflineState();
    const deviceId = await ensureDeviceId();

    setState({ status: "syncing", error: null });

    try {
      if (legacyMigratedUid !== uid) {
        await ensureProfileAndMigrateLegacy(db, user, deviceId);
        legacyMigratedUid = uid;
      }

    // 1. Read structured remote Hubs (`users/{uid}/hubs/*`)
    const hubsSnap = await getDocs(collection(db, "users", uid, "hubs"));
    const remoteHubMap = new Map<
      string,
      { entries: Record<string, unknown>; entryTimestamps: Record<string, number>; updatedAt: number }
    >();

    hubsSnap.forEach((docSnap) => {
      const d = docSnap.data() as HubCloudDoc;
      const appId = d.hub || docSnap.id;
      remoteHubMap.set(appId, {
        entries: d.entries && typeof d.entries === "object" ? d.entries : {},
        entryTimestamps: d.entryTimestamps && typeof d.entryTimestamps === "object" ? d.entryTimestamps : {},
        updatedAt: typeof d.updatedAt === "number" ? d.updatedAt : 0
      });
    });

    // 2. Read local Hub cache keys
    const allAppIds = new Set<string>(getAllApps().map((a) => a.id));
    for (const remoteAppId of remoteHubMap.keys()) allAppIds.add(remoteAppId);

    let syncedCount = 0;

    for (const appId of allAppIds) {
      const remoteHub = remoteHubMap.get(appId);
      const localEntries = await localListAppData(appId).catch(() => []);
      const localTsMap = new Map<string, number>();
      for (const entry of localEntries) {
        if (isLocalOnlyCacheKey(entry.key)) continue;
        const ts = Date.parse(entry.updatedAt);
        localTsMap.set(entry.key, Number.isFinite(ts) ? ts : 0);
      }

      const allKeys = new Set<string>([
        ...localTsMap.keys(),
        ...Object.keys(remoteHub?.entries ?? {}).filter((k) => !isLocalOnlyCacheKey(k))
      ]);

      const pushEntries: Record<string, unknown> = {};
      const pushTimestamps: Record<string, number | ReturnType<typeof deleteField>> = {};
      let needsRemotePush = false;

      for (const key of allKeys) {
        const cacheKey = `${appId}:${key}`;
        const hasRemote = Boolean(remoteHub && key in remoteHub.entries);
        const remoteTs = remoteHub?.entryTimestamps[key] ?? remoteHub?.updatedAt ?? 0;
        const localTs = localTsMap.get(key) ?? 0;
        const hasLocal = localTsMap.has(key);
        const tombstoneTs = deleteTombstones.get(cacheKey) ?? 0;

        // Respect local delete tombstones so offline-deleted keys are not resurrected from cloud
        if (!hasLocal && tombstoneTs > 0 && tombstoneTs >= remoteTs) {
          if (hasRemote) {
            pushEntries[key] = deleteField();
            pushTimestamps[key] = deleteField();
            needsRemotePush = true;
            syncedCount++;
          }
          continue;
        }

        if (hasRemote && (!hasLocal || remoteTs > localTs)) {
          const remoteVal = remoteHub!.entries[key];
          if (tombstoneTs > 0 && remoteTs > tombstoneTs) {
            deleteTombstones.delete(cacheKey);
            persistDeleteTombstones();
          }
          await withRemoteApply(cacheKey, () => localWriteAppData(appId, key, remoteVal));
          window.dispatchEvent(
            new CustomEvent("malik:cloud-data-updated", { detail: { appId, key } })
          );
          syncedCount++;
        } else if (hasLocal && (!hasRemote || localTs > remoteTs)) {
          const localVal = await localReadAppData(appId, key);
          if (localVal !== null) {
            pushEntries[key] = sanitizeForFirestore(localVal);
            pushTimestamps[key] = localTs || Date.now();
            needsRemotePush = true;
            syncedCount++;
          }
        }
      }

      if (needsRemotePush) {
        const now = Date.now();
        await setDoc(
          doc(db, "users", uid, "hubs", appId),
          {
            hub: appId,
            entries: pushEntries,
            entryTimestamps: pushTimestamps,
            updatedAt: now,
            updatedAtIso: new Date(now).toISOString(),
            deviceId
          },
          { merge: true }
        );
      }
    }

    // 3. Sync Ecosystem Settings (`users/{uid}/settings/ecosystem`)
    const settingsRef = doc(db, "users", uid, "settings", "ecosystem");
    const remoteSettingsSnap = await getDoc(settingsRef);
    const remoteSettings = (remoteSettingsSnap.exists() ? remoteSettingsSnap.data() : {}) as SettingsCloudDoc;
    const remotePrefs = remoteSettings.preferences ?? {};
    const remotePrefTs = remoteSettings.timestamps ?? {};

    const localPrefTimestamps = await readPrefTimestamps();
    const prefsToPush: Record<string, unknown> = {};
    const tsToPush: Record<string, number> = {};
    let localTsChanged = false;
    let needsSettingsPush = false;

    for (const prefKey of SYNCABLE_PREFS) {
      const hasRemote = prefKey in remotePrefs;
      const rTs = typeof remotePrefTs[prefKey] === "number" ? remotePrefTs[prefKey]! : 0;
      const lTs = localPrefTimestamps[prefKey] ?? 0;

      if (hasRemote && (lTs === 0 || rTs >= lTs)) {
        const val = remotePrefs[prefKey];
        await withRemoteApply(`pref:${prefKey}`, () => localSetPref(prefKey, val));
        localPrefTimestamps[prefKey] = rTs || Date.now();
        localTsChanged = true;
        window.dispatchEvent(
          new CustomEvent("malik:cloud-pref-updated", { detail: { key: prefKey, value: val } })
        );
      } else {
        const localVal = await localGetPref(prefKey);
        if (localVal !== null) {
          const ts = lTs || Date.now();
          prefsToPush[prefKey] = sanitizeForFirestore(localVal);
          tsToPush[prefKey] = ts;
          localPrefTimestamps[prefKey] = ts;
          localTsChanged = true;
          needsSettingsPush = true;
        }
      }
    }

    if (localTsChanged) {
      await localSetPref(PREF_TIMESTAMPS, localPrefTimestamps);
    }

    if (needsSettingsPush) {
      const now = Date.now();
      await setDoc(
        settingsRef,
        {
          preferences: prefsToPush,
          timestamps: tsToPush,
          updatedAt: now,
          updatedAtIso: new Date(now).toISOString(),
          deviceId
        },
        { merge: true }
      );
    }

    setState({
      status: "synced",
      lastSyncedAt: new Date().toISOString(),
      syncedCount: Math.max(hubsSnap.size, syncedCount),
      error: null
    });
    } catch (err) {
      setState({
        status: "error",
        error: err instanceof Error ? err.message : "Senkronizasyon hatası."
      });
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

function attachRealtimeListeners(uid: string) {
  if (!firestoreDb) return;
  detachRealtimeListeners();

  const db = firestoreDb;

  hubsUnsub = onSnapshot(
    collection(db, "users", uid, "hubs"),
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === "removed") continue;
        const d = change.doc.data() as HubCloudDoc;
        if (d.deviceId && d.deviceId === localDeviceId) continue;

        const appId = d.hub || change.doc.id;
        const entries = d.entries && typeof d.entries === "object" ? d.entries : {};
        const entryTimestamps =
          d.entryTimestamps && typeof d.entryTimestamps === "object" ? d.entryTimestamps : {};
        const docUpdatedAt = typeof d.updatedAt === "number" ? d.updatedAt : 0;

        enqueueRemoteApply(async () => {
          const localEntries = await localListAppData(appId).catch(() => []);
          const localTsMap = new Map<string, number>();
          for (const le of localEntries) {
            if (isLocalOnlyCacheKey(le.key)) continue;
            const ts = Date.parse(le.updatedAt);
            localTsMap.set(le.key, Number.isFinite(ts) ? ts : 0);
          }
          for (const [key, val] of Object.entries(entries)) {
            if (isLocalOnlyCacheKey(key)) continue;
            const cacheKey = `${appId}:${key}`;
            const remoteTs = entryTimestamps[key] ?? docUpdatedAt;
            const localTs = localTsMap.get(key) ?? 0;
            const tombstoneTs = deleteTombstones.get(cacheKey) ?? 0;
            if (tombstoneTs > 0 && tombstoneTs >= remoteTs) continue;
            if (remoteTs > 0 && localTs > remoteTs) continue;
            await withRemoteApply(cacheKey, () => localWriteAppData(appId, key, val));
            window.dispatchEvent(
              new CustomEvent("malik:cloud-data-updated", { detail: { appId, key } })
            );
          }
          setState({
            status: "synced",
            lastSyncedAt: new Date().toISOString(),
            syncedCount: snapshot.size,
            error: null
          });
        });
      }
    },
    (err) => {
      setState({ status: "error", error: err.message });
    }
  );

  settingsUnsub = onSnapshot(
    doc(db, "users", uid, "settings", "ecosystem"),
    (docSnap) => {
      if (!docSnap.exists()) return;
      const d = docSnap.data() as SettingsCloudDoc;
      if (d.deviceId && d.deviceId === localDeviceId) return;

      const preferences = d.preferences ?? {};
      const timestamps = d.timestamps ?? {};

      enqueueRemoteApply(async () => {
        for (const [prefKey, val] of Object.entries(preferences)) {
          if (!SYNCABLE_PREFS.has(prefKey)) continue;
          await withRemoteApply(`pref:${prefKey}`, () => localSetPref(prefKey, val));
          await recordPrefTimestamp(
            prefKey,
            typeof timestamps[prefKey] === "number" ? timestamps[prefKey]! : Date.now()
          );
          window.dispatchEvent(
            new CustomEvent("malik:cloud-pref-updated", { detail: { key: prefKey, value: val } })
          );
        }
      });
    },
    (err) => {
      setState({ status: "error", error: err.message });
    }
  );
}

async function flushPendingWrites(): Promise<void> {
  await hydrateOfflineState();
  if (!currentUser || !firestoreDb) return;
  const uid = currentUser.uid;
  const db = firestoreDb;
  const deviceId = await ensureDeviceId();

  let hubQueueChanged = false;
  for (const [cacheKey, entry] of Array.from(pendingHubWrites.entries())) {
    if (isLocalOnlyCacheKey(entry.key)) {
      pendingHubWrites.delete(cacheKey);
      hubQueueChanged = true;
      continue;
    }
    try {
      const hubRef = doc(db, "users", uid, "hubs", entry.appId);
      if (entry.deleted) {
        await setDoc(
          hubRef,
          {
            hub: entry.appId,
            entries: { [entry.key]: deleteField() },
            entryTimestamps: { [entry.key]: deleteField() },
            updatedAt: entry.updatedAt,
            updatedAtIso: new Date(entry.updatedAt).toISOString(),
            deviceId
          },
          { merge: true }
        );
      } else {
        await setDoc(
          hubRef,
          {
            hub: entry.appId,
            entries: { [entry.key]: sanitizeForFirestore(entry.data) },
            entryTimestamps: { [entry.key]: entry.updatedAt },
            updatedAt: entry.updatedAt,
            updatedAtIso: new Date(entry.updatedAt).toISOString(),
            deviceId
          },
          { merge: true }
        );
      }
      pendingHubWrites.delete(cacheKey);
      hubQueueChanged = true;
    } catch {
      // keep queued for next reconnect
    }
  }
  if (hubQueueChanged) {
    persistPendingHubWrites();
  }

  if (pendingPrefWrites.size > 0) {
    const preferences: Record<string, unknown> = {};
    const timestamps: Record<string, number> = {};
    let maxTs = 0;

    for (const [prefKey, entry] of pendingPrefWrites.entries()) {
      preferences[prefKey] = sanitizeForFirestore(entry.value);
      timestamps[prefKey] = entry.updatedAt;
      maxTs = Math.max(maxTs, entry.updatedAt);
    }

    try {
      await setDoc(
        doc(db, "users", uid, "settings", "ecosystem"),
        {
          preferences,
          timestamps,
          updatedAt: maxTs || Date.now(),
          updatedAtIso: new Date(maxTs || Date.now()).toISOString(),
          deviceId
        },
        { merge: true }
      );
      pendingPrefWrites.clear();
      persistPendingPrefWrites();
    } catch {
      // keep queued for next reconnect
    }
  }
}

function bindLifecycleSyncListeners(): void {
  if (lifecycleListenersBound || typeof window === "undefined") return;
  lifecycleListenersBound = true;

  window.addEventListener("online", () => {
    if (!currentUser || !firestoreDb) return;
    const user = currentUser;
    void flushPendingWrites().then(() => {
      if (currentUser?.uid === user.uid) void performFullTwoWaySync(user);
    });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (!currentUser || !firestoreDb) return;
    const now = Date.now();
    if (now - lastResumeSyncAt < 10_000) return;
    lastResumeSyncAt = now;
    const user = currentUser;
    void flushPendingWrites().then(() => {
      if (currentUser?.uid === user.uid) void performFullTwoWaySync(user);
    });
  });
}

async function bootWithConfig(config: FirebaseWebConfig, source: "env" | "local"): Promise<void> {
  await teardownFirebase();
  await ensureDeviceId();

  try {
    const existing = getApps().find((a) => a.name === FIREBASE_APP_NAME);
    firebaseApp = existing ?? initializeApp(config, FIREBASE_APP_NAME);

    try {
      firebaseAuth = initializeAuth(firebaseApp, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence],
        popupRedirectResolver: browserPopupRedirectResolver
      });
    } catch {
      firebaseAuth = getAuth(firebaseApp);
    }

    try {
      firestoreDb = initializeFirestore(firebaseApp, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
      });
    } catch {
      firestoreDb = getFirestore(firebaseApp);
    }

    bindLifecycleSyncListeners();

    setState({
      configured: true,
      configSource: source,
      projectId: config.projectId,
      status: "connecting",
      error: null
    });

    const extraAllowedEmails = (import.meta.env.VITE_ALLOWED_EMAILS as string | undefined) ?? null;
    let stickyAuthError: string | null = null;

    authUnsub = onAuthStateChanged(firebaseAuth, (user) => {
      currentUser = user;
      if (!user) {
        detachRealtimeListeners();
        const preservedError = stickyAuthError;
        stickyAuthError = null;
        setState({
          authReady: true,
          status: "signed_out",
          userEmail: null,
          userName: null,
          userPhotoUrl: null,
          userUid: null,
          error: preservedError
        });
        return;
      }

      const emailAuthorized =
        isAuthorizedEcosystemEmail(user.email, extraAllowedEmails) && user.emailVerified !== false;

      if (!emailAuthorized) {
        const deniedMsg = user.email
          ? `Bu ekosistem yalnızca yetkili hesaplara açıktır (${user.email} erişim yetkisine sahip değil).`
          : "Bu hesap yetkili değil. Malik Ecosystem yalnızca yetkili Google hesabı ile kullanılabilir.";
        stickyAuthError = deniedMsg;
        currentUser = null;
        detachRealtimeListeners();
        setState({
          authReady: true,
          status: "signed_out",
          userEmail: null,
          userName: null,
          userPhotoUrl: null,
          userUid: null,
          error: deniedMsg
        });
        if (firebaseAuth) {
          void signOut(firebaseAuth).catch(() => undefined);
        }
        return;
      }

      stickyAuthError = null;

      setState({
        authReady: true,
        status: "syncing",
        userEmail: user.email,
        userName: user.displayName,
        userPhotoUrl: user.photoURL,
        userUid: user.uid,
        error: null
      });

      void flushPendingWrites()
        .then(() => performFullTwoWaySync(user))
        .then(() => {
          if (currentUser?.uid === user.uid) {
            attachRealtimeListeners(user.uid);
          }
        });
    });
  } catch (err) {
    setState({
      authReady: true,
      configured: true,
      configSource: source,
      projectId: config.projectId,
      status: "error",
      error: err instanceof Error ? err.message : "Firebase başlatılamadı."
    });
  }
}

export async function initCloudSync(): Promise<void> {
  if (initialized) return;
  initialized = true;

  const envConfig = getEnvFirebaseConfig();
  if (envConfig) {
    await bootWithConfig(envConfig, "env");
    return;
  }

  const savedConfig = await localGetPref<FirebaseWebConfig>(PREF_FIREBASE_CONFIG);
  if (savedConfig && savedConfig.apiKey && savedConfig.projectId) {
    await bootWithConfig(savedConfig, "local");
    return;
  }

  setState({
    authReady: true,
    configured: false,
    configSource: "none",
    projectId: null,
    status: "unconfigured"
  });
}

export const cloudSync = {
  getState(): CloudSyncState {
    return state;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  async saveConfig(rawOrConfig: string | FirebaseWebConfig): Promise<{ ok: boolean; error?: string }> {
    const parsed =
      typeof rawOrConfig === "string" ? parseFirebaseConfigInput(rawOrConfig) : rawOrConfig;
    if (!parsed) {
      return {
        ok: false,
        error: "Geçerli bir Firebase yapılandırması bulunamadı (apiKey, authDomain, projectId, appId gerekli)."
      };
    }
    await localSetPref(PREF_FIREBASE_CONFIG, parsed);
    await bootWithConfig(parsed, "local");
    return { ok: true };
  },

  async clearConfig(): Promise<void> {
    await teardownFirebase();
    await localSetPref(PREF_FIREBASE_CONFIG, null);
    const envConfig = getEnvFirebaseConfig();
    if (envConfig) {
      await bootWithConfig(envConfig, "env");
    } else {
      setState({
        authReady: true,
        configured: false,
        configSource: "none",
        projectId: null,
        status: "unconfigured",
        userEmail: null,
        userName: null,
        userPhotoUrl: null,
        userUid: null,
        lastSyncedAt: null,
        syncedCount: 0,
        error: null
      });
    }
  },

  async signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
    if (!firebaseAuth) {
      return { ok: false, error: "Önce Firebase yapılandırmasını kaydetmelisin." };
    }
    try {
      setState({ status: "connecting", error: null });

      const cap = (
        window as Window & {
          Capacitor?: {
            isNativePlatform?: () => boolean;
            Plugins?: {
              FirebaseAuthentication?: {
                signInWithOpenIdConnect: (options: {
                  providerId: string;
                  customParameters?: Array<{ key: string; value: string }>;
                }) => Promise<{ credential?: { idToken?: string; accessToken?: string } }>;
                signOut: () => Promise<void>;
              };
            };
          };
        }
      ).Capacitor;
      if (cap?.isNativePlatform?.()) {
        const nativeAuth = cap.Plugins?.FirebaseAuthentication;
        if (!nativeAuth) {
          throw new Error("Native FirebaseAuthentication eklentisi bu APK derlemesinde bulunamadı.");
        }
        const result = await nativeAuth.signInWithOpenIdConnect({
          providerId: "google.com",
          customParameters: [{ key: "prompt", value: "select_account" }]
        });
        const idToken = result.credential?.idToken ?? null;
        const accessToken = result.credential?.accessToken ?? null;
        if (!idToken && !accessToken) {
          throw new Error("Google girişinden kimlik belirteci alınamadı.");
        }
        const credential = GoogleAuthProvider.credential(idToken, accessToken);
        await signInWithCredential(firebaseAuth, credential);
        return { ok: true };
      }

      if (window.malikDesktop?.auth?.signInWithGoogleExternal) {
        const res = await window.malikDesktop.auth.signInWithGoogleExternal();
        if (!res.fallbackPopup) {
          if (!res.ok || (!res.idToken && !res.accessToken)) {
            throw new Error(res.error || "Tarayıcı üzerinden Google girişi tamamlanamadı.");
          }
          const credential = GoogleAuthProvider.credential(
            res.idToken ?? null,
            res.accessToken ?? null
          );
          await signInWithCredential(firebaseAuth, credential);
          return { ok: true };
        }
      }

      if (window.location.protocol === "file:") {
        const msg =
          "Google girişi yerel dosya (file://) modunda desteklenmiyor. Masaüstü uygulamasını normal şekilde başlat.";
        setState({ status: "signed_out", error: msg });
        return { ok: false, error: msg };
      }

      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(firebaseAuth, provider);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google ile giriş başarısız.";
      setState({ status: "signed_out", error: msg });
      return { ok: false, error: msg };
    }
  },

  async signOut(): Promise<void> {
    if (!firebaseAuth) return;
    detachRealtimeListeners();
    try {
      const cap = (
        window as Window & {
          Capacitor?: {
            isNativePlatform?: () => boolean;
            Plugins?: {
              FirebaseAuthentication?: {
                signOut: () => Promise<void>;
              };
            };
          };
        }
      ).Capacitor;
      if (cap?.isNativePlatform?.()) {
        await cap.Plugins?.FirebaseAuthentication?.signOut();
      }
    } catch {
      // ignore native signOut errors
    }
    await signOut(firebaseAuth);
  },

  async syncNow(): Promise<void> {
    if (!currentUser) return;
    await flushPendingWrites();
    await performFullTwoWaySync(currentUser);
  },

  notifyLocalAppDataWrite(appId: string, key: string, data: unknown): void {
    if (isLocalOnlyCacheKey(key)) return;
    const cacheKey = `${appId}:${key}`;
    if (applyingRemoteKeys.has(cacheKey)) return;
    const updatedAt = Date.now();

    if (deleteTombstones.delete(cacheKey)) {
      persistDeleteTombstones();
    }

    if (!currentUser || !firestoreDb) {
      pendingHubWrites.set(cacheKey, { appId, key, data, updatedAt });
      persistPendingHubWrites();
      return;
    }

    const uid = currentUser.uid;
    const db = firestoreDb;

    void (async () => {
      try {
        const deviceId = await ensureDeviceId();
        await setDoc(
          doc(db, "users", uid, "hubs", appId),
          {
            hub: appId,
            entries: { [key]: sanitizeForFirestore(data) },
            entryTimestamps: { [key]: updatedAt },
            updatedAt,
            updatedAtIso: new Date(updatedAt).toISOString(),
            deviceId
          },
          { merge: true }
        );
        if (pendingHubWrites.delete(cacheKey)) {
          persistPendingHubWrites();
        }
        setState({
          status: "synced",
          lastSyncedAt: new Date().toISOString(),
          error: null
        });
      } catch (err) {
        pendingHubWrites.set(cacheKey, { appId, key, data, updatedAt });
        persistPendingHubWrites();
        setState({
          status: "error",
          error: err instanceof Error ? err.message : "Bulut kaydı başarısız."
        });
      }
    })();
  },

  notifyLocalAppDataDelete(appId: string, key: string): void {
    if (isLocalOnlyCacheKey(key)) return;
    const cacheKey = `${appId}:${key}`;
    if (applyingRemoteKeys.has(cacheKey)) return;
    const updatedAt = Date.now();

    deleteTombstones.set(cacheKey, updatedAt);
    persistDeleteTombstones();

    if (!currentUser || !firestoreDb) {
      pendingHubWrites.set(cacheKey, { appId, key, deleted: true, updatedAt });
      persistPendingHubWrites();
      return;
    }

    const uid = currentUser.uid;
    const db = firestoreDb;

    void (async () => {
      try {
        const deviceId = await ensureDeviceId();
        await setDoc(
          doc(db, "users", uid, "hubs", appId),
          {
            hub: appId,
            entries: { [key]: deleteField() },
            entryTimestamps: { [key]: deleteField() },
            updatedAt,
            updatedAtIso: new Date(updatedAt).toISOString(),
            deviceId
          },
          { merge: true }
        );
        if (pendingHubWrites.delete(cacheKey)) {
          persistPendingHubWrites();
        }
      } catch {
        pendingHubWrites.set(cacheKey, { appId, key, deleted: true, updatedAt });
        persistPendingHubWrites();
      }
    })();
  },

  notifyLocalPrefWrite(key: string, value: unknown): void {
    if (applyingRemoteKeys.has(`pref:${key}`) || !SYNCABLE_PREFS.has(key)) return;
    const updatedAt = Date.now();
    void recordPrefTimestamp(key, updatedAt);

    if (!currentUser || !firestoreDb) {
      pendingPrefWrites.set(key, { value, updatedAt });
      persistPendingPrefWrites();
      return;
    }

    const uid = currentUser.uid;
    const db = firestoreDb;

    void (async () => {
      try {
        const deviceId = await ensureDeviceId();
        await setDoc(
          doc(db, "users", uid, "settings", "ecosystem"),
          {
            preferences: { [key]: sanitizeForFirestore(value) },
            timestamps: { [key]: updatedAt },
            updatedAt,
            updatedAtIso: new Date(updatedAt).toISOString(),
            deviceId
          },
          { merge: true }
        );
        if (pendingPrefWrites.delete(key)) {
          persistPendingPrefWrites();
        }
      } catch {
        pendingPrefWrites.set(key, { value, updatedAt });
        persistPendingPrefWrites();
      }
    })();
  }
};

export function getCloudFirestoreContext(): { db: Firestore; uid: string } | null {
  if (!firestoreDb || !currentUser) return null;
  return { db: firestoreDb, uid: currentUser.uid };
}

export function useCloudSyncState(): CloudSyncState {
  return useSyncExternalStore(cloudSync.subscribe, cloudSync.getState, cloudSync.getState);
}
