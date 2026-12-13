import { useSyncExternalStore } from "react";
import { initializeApp, deleteApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type Unsubscribe as AuthUnsubscribe,
  type User
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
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
import { idbDeleteAppData, idbGetPref, idbListAppData, idbReadAppData, idbSetPref, idbWriteAppData } from "./idbStorage";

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
  configured: boolean;
  configSource: "env" | "local" | "none";
  projectId: string | null;
  status: CloudSyncStatus;
  userEmail: string | null;
  userUid: string | null;
  lastSyncedAt: string | null;
  syncedCount: number;
  error: string | null;
}

const SYNCABLE_PREFS = new Set([
  "theme",
  "transitions-enabled",
  "custom-shortcuts",
  "startup-behavior",
  "last-app-id"
]);

const PREF_FIREBASE_CONFIG = "firebase-config";
const PREF_DEVICE_ID = "cloud-sync-device-id";
const PREF_TIMESTAMPS = "cloud-pref-timestamps";

let state: CloudSyncState = {
  configured: false,
  configSource: "none",
  projectId: null,
  status: "unconfigured",
  userEmail: null,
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
let appDataUnsub: FirestoreUnsubscribe | null = null;
let prefsUnsub: FirestoreUnsubscribe | null = null;
let currentUser: User | null = null;
let localDeviceId = "";
let applyingRemoteDepth = 0;
let lastResumeSyncAt = 0;

interface PendingAppWrite {
  appId: string;
  key: string;
  data?: unknown;
  deleted?: boolean;
  updatedAt: number;
}

const pendingAppWrites = new Map<string, PendingAppWrite>();
const pendingPrefWrites = new Map<string, { value: unknown; updatedAt: number }>();

async function withRemoteApply<T>(fn: () => Promise<T>): Promise<T> {
  applyingRemoteDepth += 1;
  try {
    return await fn();
  } finally {
    applyingRemoteDepth = Math.max(0, applyingRemoteDepth - 1);
  }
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

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(patch: Partial<CloudSyncState>) {
  state = { ...state, ...patch };
  emit();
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

/**
 * Parses either raw JSON or a copy-pasted JS `const firebaseConfig = { ... };` snippet from Firebase Console.
 */
export function parseFirebaseConfigInput(input: string): FirebaseWebConfig | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const braceStart = trimmed.indexOf("{");
  const braceEnd = trimmed.lastIndexOf("}");
  if (braceStart === -1 || braceEnd === -1 || braceEnd <= braceStart) {
    return null;
  }

  let candidate = trimmed.slice(braceStart, braceEnd + 1);
  // Convert unquoted JS object keys & single quotes into valid JSON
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

// Low-level local DB helpers (bypassing cloudSync push to avoid infinite echo loops)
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

async function localDeleteAppData(appId: string, key: string): Promise<void> {
  if (window.malikDesktop?.storage) {
    await window.malikDesktop.storage.delete(appId, key);
    return;
  }
  await idbDeleteAppData(appId, key);
}

async function localListAppData(appId: string) {
  if (window.malikDesktop?.storage) {
    return window.malikDesktop.storage.list(appId);
  }
  return idbListAppData(appId);
}

function makeAppDataDocId(appId: string, key: string): string {
  return `${encodeURIComponent(appId)}__${encodeURIComponent(key)}`;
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
  if (appDataUnsub) {
    appDataUnsub();
    appDataUnsub = null;
  }
  if (prefsUnsub) {
    prefsUnsub();
    prefsUnsub = null;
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

async function performFullTwoWaySync(uid: string): Promise<void> {
  if (!firestoreDb) return;
  const db = firestoreDb;
  const deviceId = await ensureDeviceId();

  setState({ status: "syncing", error: null });

  try {
    const appDataCol = collection(db, "users", uid, "appData");
    const remoteSnap = await getDocs(appDataCol);
    const remoteMap = new Map<
      string,
      { appId: string; key: string; dataJson: string; updatedAt: number; deviceId?: string }
    >();

    remoteSnap.forEach((docSnap) => {
      const d = docSnap.data() as {
        appId?: string;
        key?: string;
        dataJson?: string;
        updatedAt?: number;
        deviceId?: string;
      };
      if (d.appId && d.key && typeof d.dataJson === "string") {
        remoteMap.set(docSnap.id, {
          appId: d.appId,
          key: d.key,
          dataJson: d.dataJson,
          updatedAt: typeof d.updatedAt === "number" ? d.updatedAt : 0,
          deviceId: d.deviceId
        });
      }
    });

    const apps = getAllApps();
    const localMap = new Map<string, { appId: string; key: string; updatedAt: number }>();

    for (const app of apps) {
      const entries = await localListAppData(app.id).catch(() => []);
      for (const entry of entries) {
        const docId = makeAppDataDocId(app.id, entry.key);
        const ts = Date.parse(entry.updatedAt);
        localMap.set(docId, {
          appId: app.id,
          key: entry.key,
          updatedAt: Number.isFinite(ts) ? ts : 0
        });
      }
    }

    let syncedCount = 0;

    // 1. Pull remote entries that are newer than local (or missing locally)
    for (const [docId, remote] of remoteMap.entries()) {
      const local = localMap.get(docId);
      if (!local || remote.updatedAt > local.updatedAt + 1000) {
        try {
          const parsed = JSON.parse(remote.dataJson);
          await withRemoteApply(() => localWriteAppData(remote.appId, remote.key, parsed));
          window.dispatchEvent(
            new CustomEvent("malik:cloud-data-updated", {
              detail: { appId: remote.appId, key: remote.key }
            })
          );
          syncedCount++;
        } catch {
          // skip malformed remote payload
        }
      }
    }

    // 2. Push local entries that are newer than remote (or missing remotely)
    for (const [docId, local] of localMap.entries()) {
      const remote = remoteMap.get(docId);
      if (!remote || local.updatedAt > remote.updatedAt + 1000) {
        const data = await localReadAppData(local.appId, local.key);
        if (data !== null) {
          await setDoc(doc(db, "users", uid, "appData", docId), {
            appId: local.appId,
            key: local.key,
            dataJson: JSON.stringify(data),
            updatedAt: local.updatedAt || Date.now(),
            deviceId
          });
          syncedCount++;
        }
      }
    }

    // 3. Sync portable preferences (timestamp-aware so offline edits are never clobbered)
    const prefsCol = collection(db, "users", uid, "prefs");
    const remotePrefsSnap = await getDocs(prefsCol);
    const localPrefTimestamps = await readPrefTimestamps();
    const remotePrefsMap = new Map<string, { valueJson: string; updatedAt: number }>();

    for (const docSnap of remotePrefsSnap.docs) {
      const d = docSnap.data() as { key?: string; valueJson?: string; updatedAt?: number };
      if (!d.key || !SYNCABLE_PREFS.has(d.key) || typeof d.valueJson !== "string") continue;
      remotePrefsMap.set(d.key, {
        valueJson: d.valueJson,
        updatedAt: typeof d.updatedAt === "number" ? d.updatedAt : 0
      });
    }

    let timestampsChanged = false;
    for (const prefKey of SYNCABLE_PREFS) {
      const remote = remotePrefsMap.get(prefKey);
      const localTs = localPrefTimestamps[prefKey] ?? 0;

      if (remote && (localTs === 0 || remote.updatedAt >= localTs)) {
        try {
          const val = JSON.parse(remote.valueJson);
          await withRemoteApply(() => localSetPref(prefKey, val));
          localPrefTimestamps[prefKey] = remote.updatedAt || Date.now();
          timestampsChanged = true;
          window.dispatchEvent(
            new CustomEvent("malik:cloud-pref-updated", { detail: { key: prefKey, value: val } })
          );
        } catch {
          // ignore malformed remote pref
        }
      } else {
        const localVal = await localGetPref(prefKey);
        if (localVal !== null) {
          const ts = localTs || Date.now();
          await setDoc(doc(db, "users", uid, "prefs", prefKey), {
            key: prefKey,
            valueJson: JSON.stringify(localVal),
            updatedAt: ts,
            deviceId
          });
          localPrefTimestamps[prefKey] = ts;
          timestampsChanged = true;
        }
      }
    }

    if (timestampsChanged) {
      await localSetPref(PREF_TIMESTAMPS, localPrefTimestamps);
    }

    setState({
      status: "synced",
      lastSyncedAt: new Date().toISOString(),
      syncedCount: Math.max(remoteMap.size, localMap.size, syncedCount),
      error: null
    });
  } catch (err) {
    setState({
      status: "error",
      error: err instanceof Error ? err.message : "Senkronizasyon hatası."
    });
  }
}

function attachRealtimeListeners(uid: string) {
  if (!firestoreDb) return;
  detachRealtimeListeners();

  const db = firestoreDb;

  appDataUnsub = onSnapshot(
    collection(db, "users", uid, "appData"),
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        const d = change.doc.data() as {
          appId?: string;
          key?: string;
          dataJson?: string;
          deviceId?: string;
        };
        if (!d.appId || !d.key) continue;
        if (d.deviceId && d.deviceId === localDeviceId) continue;

        if (change.type === "removed") {
          void (async () => {
            await withRemoteApply(() => localDeleteAppData(d.appId!, d.key!));
            window.dispatchEvent(
              new CustomEvent("malik:cloud-data-updated", {
                detail: { appId: d.appId, key: d.key, deleted: true }
              })
            );
          })();
        } else if (typeof d.dataJson === "string") {
          void (async () => {
            try {
              const parsed = JSON.parse(d.dataJson!);
              await withRemoteApply(() => localWriteAppData(d.appId!, d.key!, parsed));
              setState({
                status: "synced",
                lastSyncedAt: new Date().toISOString(),
                syncedCount: snapshot.size,
                error: null
              });
              window.dispatchEvent(
                new CustomEvent("malik:cloud-data-updated", {
                  detail: { appId: d.appId, key: d.key }
                })
              );
            } catch {
              // ignore malformed payload
            }
          })();
        }
      }
    },
    (err) => {
      setState({
        status: "error",
        error: err.message
      });
    }
  );

  prefsUnsub = onSnapshot(collection(db, "users", uid, "prefs"), (snapshot) => {
    for (const change of snapshot.docChanges()) {
      if (change.type === "removed") continue;
      const d = change.doc.data() as {
        key?: string;
        valueJson?: string;
        updatedAt?: number;
        deviceId?: string;
      };
      if (!d.key || !SYNCABLE_PREFS.has(d.key) || typeof d.valueJson !== "string") continue;
      if (d.deviceId && d.deviceId === localDeviceId) continue;

      void (async () => {
        try {
          const val = JSON.parse(d.valueJson!);
          await withRemoteApply(() => localSetPref(d.key!, val));
          await recordPrefTimestamp(d.key!, typeof d.updatedAt === "number" ? d.updatedAt : Date.now());
          window.dispatchEvent(
            new CustomEvent("malik:cloud-pref-updated", { detail: { key: d.key, value: val } })
          );
        } catch {
          // ignore malformed payload
        }
      })();
    }
  });
}

async function flushPendingWrites(): Promise<void> {
  if (!currentUser || !firestoreDb) return;
  const uid = currentUser.uid;
  const db = firestoreDb;
  const deviceId = await ensureDeviceId();

  for (const [docId, entry] of Array.from(pendingAppWrites.entries())) {
    try {
      if (entry.deleted) {
        await deleteDoc(doc(db, "users", uid, "appData", docId));
      } else {
        await setDoc(doc(db, "users", uid, "appData", docId), {
          appId: entry.appId,
          key: entry.key,
          dataJson: JSON.stringify(entry.data),
          updatedAt: entry.updatedAt,
          deviceId
        });
      }
      pendingAppWrites.delete(docId);
    } catch {
      // keep in queue for next online reconnect
    }
  }

  for (const [prefKey, entry] of Array.from(pendingPrefWrites.entries())) {
    try {
      await setDoc(doc(db, "users", uid, "prefs", prefKey), {
        key: prefKey,
        valueJson: JSON.stringify(entry.value),
        updatedAt: entry.updatedAt,
        deviceId
      });
      pendingPrefWrites.delete(prefKey);
    } catch {
      // keep in queue for next online reconnect
    }
  }
}

function bindLifecycleSyncListeners(): void {
  if (lifecycleListenersBound || typeof window === "undefined") return;
  lifecycleListenersBound = true;

  window.addEventListener("online", () => {
    if (!currentUser || !firestoreDb) return;
    void flushPendingWrites().then(() => {
      if (currentUser) void performFullTwoWaySync(currentUser.uid);
    });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (!currentUser || !firestoreDb) return;
    const now = Date.now();
    if (now - lastResumeSyncAt < 10_000) return;
    lastResumeSyncAt = now;
    void flushPendingWrites().then(() => {
      if (currentUser) void performFullTwoWaySync(currentUser.uid);
    });
  });
}

async function bootWithConfig(config: FirebaseWebConfig, source: "env" | "local"): Promise<void> {
  await teardownFirebase();
  await ensureDeviceId();

  try {
    firebaseApp = initializeApp(config, `malik-sync-${Date.now()}`);
    firebaseAuth = getAuth(firebaseApp);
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

    authUnsub = onAuthStateChanged(firebaseAuth, (user) => {
      currentUser = user;
      if (!user) {
        detachRealtimeListeners();
        setState({
          status: "signed_out",
          userEmail: null,
          userUid: null,
          error: null
        });
        return;
      }

      setState({
        status: "syncing",
        userEmail: user.email,
        userUid: user.uid,
        error: null
      });

      void flushPendingWrites()
        .then(() => performFullTwoWaySync(user.uid))
        .then(() => {
          if (currentUser?.uid === user.uid) {
            attachRealtimeListeners(user.uid);
          }
        });
    });
  } catch (err) {
    setState({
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
        configured: false,
        configSource: "none",
        projectId: null,
        status: "unconfigured",
        userEmail: null,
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
                signInWithGoogle: () => Promise<{ credential?: { idToken?: string } }>;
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
        const result = await nativeAuth.signInWithGoogle();
        const idToken = result.credential?.idToken;
        if (!idToken) {
          throw new Error("Google girişinden kimlik belirteci (idToken) alınamadı.");
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(firebaseAuth, credential);
        return { ok: true };
      }

      if (window.location.protocol === "file:") {
        const msg =
          "Google pop-up girişi yerel dosya (file://) modunda tarayıcı tarafından engelleniyor. Masaüstünde geliştirme sunucusundan (localhost) veya E-posta/Şifre ile giriş yapabilirsin.";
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

  async signIn(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
    if (!firebaseAuth) {
      return { ok: false, error: "Önce Firebase yapılandırmasını kaydetmelisin." };
    }
    try {
      setState({ status: "connecting", error: null });
      await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Giriş başarısız.";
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
    await performFullTwoWaySync(currentUser.uid);
  },

  notifyLocalAppDataWrite(appId: string, key: string, data: unknown): void {
    if (applyingRemoteDepth > 0) return;
    const docId = makeAppDataDocId(appId, key);
    const updatedAt = Date.now();

    if (!currentUser || !firestoreDb) {
      pendingAppWrites.set(docId, { appId, key, data, updatedAt });
      return;
    }

    const uid = currentUser.uid;
    const db = firestoreDb;

    void (async () => {
      try {
        const deviceId = await ensureDeviceId();
        await setDoc(doc(db, "users", uid, "appData", docId), {
          appId,
          key,
          dataJson: JSON.stringify(data),
          updatedAt,
          deviceId
        });
        pendingAppWrites.delete(docId);
        setState({
          status: "synced",
          lastSyncedAt: new Date().toISOString(),
          error: null
        });
      } catch (err) {
        pendingAppWrites.set(docId, { appId, key, data, updatedAt });
        setState({
          status: "error",
          error: err instanceof Error ? err.message : "Bulut kaydı başarısız."
        });
      }
    })();
  },

  notifyLocalAppDataDelete(appId: string, key: string): void {
    if (applyingRemoteDepth > 0) return;
    const docId = makeAppDataDocId(appId, key);
    const updatedAt = Date.now();

    if (!currentUser || !firestoreDb) {
      pendingAppWrites.set(docId, { appId, key, deleted: true, updatedAt });
      return;
    }

    const uid = currentUser.uid;
    const db = firestoreDb;

    void deleteDoc(doc(db, "users", uid, "appData", docId))
      .then(() => {
        pendingAppWrites.delete(docId);
      })
      .catch(() => {
        pendingAppWrites.set(docId, { appId, key, deleted: true, updatedAt });
      });
  },

  notifyLocalPrefWrite(key: string, value: unknown): void {
    if (applyingRemoteDepth > 0 || !SYNCABLE_PREFS.has(key)) return;
    const updatedAt = Date.now();
    void recordPrefTimestamp(key, updatedAt);

    if (!currentUser || !firestoreDb) {
      pendingPrefWrites.set(key, { value, updatedAt });
      return;
    }

    const uid = currentUser.uid;
    const db = firestoreDb;

    void (async () => {
      try {
        const deviceId = await ensureDeviceId();
        await setDoc(doc(db, "users", uid, "prefs", key), {
          key,
          valueJson: JSON.stringify(value),
          updatedAt,
          deviceId
        });
        pendingPrefWrites.delete(key);
      } catch {
        pendingPrefWrites.set(key, { value, updatedAt });
      }
    })();
  }
};

export function useCloudSyncState(): CloudSyncState {
  return useSyncExternalStore(cloudSync.subscribe, cloudSync.getState, cloudSync.getState);
}
