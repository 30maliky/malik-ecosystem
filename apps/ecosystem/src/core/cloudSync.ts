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
  onSnapshot,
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
let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let authUnsub: AuthUnsubscribe | null = null;
let appDataUnsub: FirestoreUnsubscribe | null = null;
let prefsUnsub: FirestoreUnsubscribe | null = null;
let currentUser: User | null = null;
let localDeviceId = "";
let applyingRemote = false;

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
          applyingRemote = true;
          await localWriteAppData(remote.appId, remote.key, parsed);
          applyingRemote = false;
          window.dispatchEvent(
            new CustomEvent("malik:cloud-data-updated", {
              detail: { appId: remote.appId, key: remote.key }
            })
          );
          syncedCount++;
        } catch {
          applyingRemote = false;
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

    // 3. Sync portable preferences
    const prefsCol = collection(db, "users", uid, "prefs");
    const remotePrefsSnap = await getDocs(prefsCol);
    const seenPrefs = new Set<string>();

    for (const docSnap of remotePrefsSnap.docs) {
      const d = docSnap.data() as { key?: string; valueJson?: string; updatedAt?: number };
      if (!d.key || !SYNCABLE_PREFS.has(d.key) || typeof d.valueJson !== "string") continue;
      seenPrefs.add(d.key);
      try {
        const val = JSON.parse(d.valueJson);
        applyingRemote = true;
        await localSetPref(d.key, val);
        applyingRemote = false;
        window.dispatchEvent(
          new CustomEvent("malik:cloud-pref-updated", { detail: { key: d.key, value: val } })
        );
      } catch {
        applyingRemote = false;
      }
    }

    for (const prefKey of SYNCABLE_PREFS) {
      if (seenPrefs.has(prefKey)) continue;
      const localVal = await localGetPref(prefKey);
      if (localVal !== null) {
        await setDoc(doc(db, "users", uid, "prefs", prefKey), {
          key: prefKey,
          valueJson: JSON.stringify(localVal),
          updatedAt: Date.now(),
          deviceId
        });
      }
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
            applyingRemote = true;
            await localDeleteAppData(d.appId!, d.key!);
            applyingRemote = false;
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
              applyingRemote = true;
              await localWriteAppData(d.appId!, d.key!, parsed);
              applyingRemote = false;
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
              applyingRemote = false;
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
      const d = change.doc.data() as { key?: string; valueJson?: string; deviceId?: string };
      if (!d.key || !SYNCABLE_PREFS.has(d.key) || typeof d.valueJson !== "string") continue;
      if (d.deviceId && d.deviceId === localDeviceId) continue;

      void (async () => {
        try {
          const val = JSON.parse(d.valueJson!);
          applyingRemote = true;
          await localSetPref(d.key!, val);
          applyingRemote = false;
          window.dispatchEvent(
            new CustomEvent("malik:cloud-pref-updated", { detail: { key: d.key, value: val } })
          );
        } catch {
          applyingRemote = false;
        }
      })();
    }
  });
}

async function bootWithConfig(config: FirebaseWebConfig, source: "env" | "local"): Promise<void> {
  await teardownFirebase();
  await ensureDeviceId();

  try {
    firebaseApp = initializeApp(config, `malik-sync-${Date.now()}`);
    firebaseAuth = getAuth(firebaseApp);
    firestoreDb = getFirestore(firebaseApp);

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

      void performFullTwoWaySync(user.uid).then(() => {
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
              Browser?: {
                open: (opts: { url: string }) => Promise<void>;
                close: () => Promise<void>;
              };
              App?: {
                addListener: (
                  event: "appUrlOpen",
                  cb: (data: { url: string }) => void
                ) => { remove: () => Promise<void> | void } | Promise<{ remove: () => Promise<void> | void }>;
              };
            };
          };
        }
      ).Capacitor;
      if (cap?.isNativePlatform?.()) {
        const browserPlugin = cap.Plugins?.Browser;
        const appPlugin = cap.Plugins?.App;
        if (!browserPlugin || !appPlugin) {
          throw new Error("Mobil tarayıcı giriş eklentileri (Browser/App) bu APK derlemesinde bulunamadı.");
        }

        const nonce =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

        const idToken = await new Promise<string>((resolve, reject) => {
          let settled = false;
          let listenerHandle: { remove: () => Promise<void> | void } | null = null;
          const cleanup = () => {
            if (listenerHandle) {
              void Promise.resolve(listenerHandle.remove()).catch(() => undefined);
              listenerHandle = null;
            }
          };

          const timer = window.setTimeout(() => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new Error("Tarayıcı girişi zaman aşımına uğradı."));
          }, 180_000);

          void Promise.resolve(
            appPlugin.addListener("appUrlOpen", (data) => {
              if (settled || !data?.url) return;
              if (!data.url.startsWith("com.malik.ecosystem://auth")) return;
              try {
                const parsed = new URL(data.url);
                const returnedState = parsed.searchParams.get("state");
                const returnedToken = parsed.searchParams.get("id_token");
                const returnedError = parsed.searchParams.get("error");
                if (returnedState !== nonce) return;

                settled = true;
                window.clearTimeout(timer);
                cleanup();
                void browserPlugin.close().catch(() => undefined);

                if (returnedToken) {
                  resolve(returnedToken);
                } else {
                  reject(new Error(returnedError || "Google kimlik belirteci alınamadı."));
                }
              } catch {
                // ignore malformed deep links
              }
            })
          )
            .then((handle) => {
              listenerHandle = handle;
              const authUrl = `https://malik-ecosystem.web.app/?mobile_auth_state=${encodeURIComponent(nonce)}`;
              return browserPlugin.open({ url: authUrl });
            })
            .catch((err) => {
              if (settled) return;
              settled = true;
              window.clearTimeout(timer);
              cleanup();
              reject(err instanceof Error ? err : new Error("Tarayıcı açılamadı."));
            });
        });

        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(firebaseAuth, credential);
        return { ok: true };
      }

      if (window.malikDesktop?.auth?.signInWithGoogleExternal) {
        const res = await window.malikDesktop.auth.signInWithGoogleExternal();
        if (!res.ok || !res.idToken) {
          throw new Error(res.error || "Tarayıcı üzerinden Google girişi tamamlanamadı.");
        }
        const credential = GoogleAuthProvider.credential(res.idToken);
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

  async completeMobileExternalAuth(
    authState: string
  ): Promise<{ ok: boolean; error?: string }> {
    await initCloudSync();
    if (!firebaseAuth) {
      return { ok: false, error: "Firebase yapılandırması yüklenemedi." };
    }
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(firebaseAuth, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken;
      if (!idToken) {
        throw new Error("Google kimlik belirteci (idToken) alınamadı.");
      }
      const deepLink = `com.malik.ecosystem://auth?state=${encodeURIComponent(authState)}&id_token=${encodeURIComponent(idToken)}`;
      window.location.href = deepLink;
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Google girişi başarısız." };
    }
  },

  async completeDesktopExternalAuth(
    port: string,
    authState: string
  ): Promise<{ ok: boolean; error?: string }> {
    await initCloudSync();
    if (!firebaseAuth) {
      return { ok: false, error: "Firebase yapılandırması yüklenemedi." };
    }
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(firebaseAuth, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken;
      if (!idToken) {
        throw new Error("Google kimlik belirteci (idToken) alınamadı.");
      }
      const numericPort = Number(port);
      if (!Number.isInteger(numericPort) || numericPort < 1024 || numericPort > 65535) {
        throw new Error("Geçersiz yerel port.");
      }
      const resp = await fetch(`http://localhost:${numericPort}/__desktop_auth_callback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: authState, idToken })
      });
      if (!resp.ok) {
        throw new Error("Masaüstü uygulamasına kimlik bilgisi iletilemedi.");
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Google girişi başarısız." };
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
    if (applyingRemote || !currentUser || !firestoreDb) return;
    const uid = currentUser.uid;
    const db = firestoreDb;
    const docId = makeAppDataDocId(appId, key);

    void (async () => {
      try {
        const deviceId = await ensureDeviceId();
        await setDoc(doc(db, "users", uid, "appData", docId), {
          appId,
          key,
          dataJson: JSON.stringify(data),
          updatedAt: Date.now(),
          deviceId
        });
        setState({
          status: "synced",
          lastSyncedAt: new Date().toISOString(),
          error: null
        });
      } catch (err) {
        setState({
          status: "error",
          error: err instanceof Error ? err.message : "Bulut kaydı başarısız."
        });
      }
    })();
  },

  notifyLocalAppDataDelete(appId: string, key: string): void {
    if (applyingRemote || !currentUser || !firestoreDb) return;
    const uid = currentUser.uid;
    const db = firestoreDb;
    const docId = makeAppDataDocId(appId, key);

    void deleteDoc(doc(db, "users", uid, "appData", docId)).catch(() => undefined);
  },

  notifyLocalPrefWrite(key: string, value: unknown): void {
    if (applyingRemote || !currentUser || !firestoreDb || !SYNCABLE_PREFS.has(key)) return;
    const uid = currentUser.uid;
    const db = firestoreDb;

    void (async () => {
      try {
        const deviceId = await ensureDeviceId();
        await setDoc(doc(db, "users", uid, "prefs", key), {
          key,
          valueJson: JSON.stringify(value),
          updatedAt: Date.now(),
          deviceId
        });
      } catch {
        // non-blocking preference sync
      }
    })();
  }
};

export function useCloudSyncState(): CloudSyncState {
  return useSyncExternalStore(cloudSync.subscribe, cloudSync.getState, cloudSync.getState);
}
