import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import type { FirebaseWebConfig } from "../src/core/cloudSync";

// Shared mock stores and spies reset in beforeEach
const mockPrefs = new Map<string, unknown>();
const mockAppData = new Map<string, { data: unknown; updatedAt: string }>();

const DELETE_FIELD_SENTINEL = { __sentinel: "deleteField" };

const setDocMock = vi.fn();
const getDocMock = vi.fn();
const getDocsMock = vi.fn();
const deleteDocMock = vi.fn();
const onSnapshotMock = vi.fn();

let authStateCallback: ((user: User | null) => void) | null = null;
const snapshotHandlers = new Map<string, (snap: unknown) => void>();

vi.mock("firebase/app", () => ({
  getApps: vi.fn(() => []),
  initializeApp: vi.fn((_cfg: unknown, name: string) => ({ name })),
  deleteApp: vi.fn(async () => undefined)
}));

vi.mock("firebase/auth", () => ({
  browserLocalPersistence: {},
  browserPopupRedirectResolver: {},
  indexedDBLocalPersistence: {},
  initializeAuth: vi.fn(() => ({ __mockAuth: true })),
  getAuth: vi.fn(() => ({ __mockAuth: true })),
  GoogleAuthProvider: class {
    setCustomParameters = vi.fn();
    static credential = vi.fn((idToken: string | null, accessToken: string | null) => ({
      idToken,
      accessToken
    }));
    static credentialFromResult = vi.fn(() => null);
  },
  onAuthStateChanged: vi.fn((_auth: unknown, cb: (user: User | null) => void) => {
    authStateCallback = cb;
    return () => {
      authStateCallback = null;
    };
  }),
  signInWithPopup: vi.fn(async () => ({})),
  signInWithCredential: vi.fn(async () => ({})),
  signOut: vi.fn(async () => {
    authStateCallback?.(null);
  })
}));

vi.mock("firebase/firestore", () => ({
  initializeFirestore: vi.fn(() => ({ __mockDb: true })),
  getFirestore: vi.fn(() => ({ __mockDb: true })),
  persistentLocalCache: vi.fn(() => ({})),
  persistentMultipleTabManager: vi.fn(() => ({})),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({
    path: segments.join("/"),
    id: segments[segments.length - 1]
  })),
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({
    path: segments.join("/")
  })),
  deleteField: vi.fn(() => DELETE_FIELD_SENTINEL),
  setDoc: (...args: unknown[]) => setDocMock(...args),
  getDoc: (...args: unknown[]) => getDocMock(...args),
  getDocs: (...args: unknown[]) => getDocsMock(...args),
  deleteDoc: (...args: unknown[]) => deleteDocMock(...args),
  onSnapshot: (ref: { path: string }, onNext: (snap: unknown) => void, onError?: (err: Error) => void) => {
    onSnapshotMock(ref, onNext, onError);
    snapshotHandlers.set(ref.path, onNext);
    return () => {
      snapshotHandlers.delete(ref.path);
    };
  }
}));

vi.mock("../src/core/registry", () => ({
  getAllApps: () => [{ id: "farsca" }, { id: "gym" }]
}));

vi.mock("../src/core/idbStorage", () => ({
  idbGetPref: vi.fn(async (key: string) => (mockPrefs.has(key) ? mockPrefs.get(key) : null)),
  idbSetPref: vi.fn(async (key: string, value: unknown) => {
    if (value === null) mockPrefs.delete(key);
    else mockPrefs.set(key, value);
  }),
  idbReadAppData: vi.fn(async (appId: string, key: string) => {
    const entry = mockAppData.get(`${appId}:${key}`);
    return entry ? entry.data : null;
  }),
  idbWriteAppData: vi.fn(async (appId: string, key: string, data: unknown) => {
    mockAppData.set(`${appId}:${key}`, { data, updatedAt: new Date().toISOString() });
  }),
  idbListAppData: vi.fn(async (appId: string) => {
    const out: Array<{ key: string; updatedAt: string; sizeBytes: number }> = [];
    for (const [k, v] of mockAppData.entries()) {
      if (k.startsWith(`${appId}:`)) {
        out.push({
          key: k.slice(appId.length + 1),
          updatedAt: v.updatedAt,
          sizeBytes: JSON.stringify(v.data).length
        });
      }
    }
    return out;
  })
}));

const VALID_CONFIG: FirebaseWebConfig = {
  apiKey: "AIzaSyTestKey123",
  authDomain: "malik-test.firebaseapp.com",
  projectId: "malik-test",
  appId: "1:123456:web:abcdef"
};

const MOCK_USER = {
  uid: "uid-42",
  email: "30maliky@gmail.com",
  displayName: "Malik",
  photoURL: "https://example.com/avatar.png"
} as User;

async function flushMicrotasks(ticks = 8) {
  for (let i = 0; i < ticks; i++) {
    await Promise.resolve();
  }
}

describe("cloudSync", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockPrefs.clear();
    mockAppData.clear();
    snapshotHandlers.clear();
    authStateCallback = null;

    setDocMock.mockResolvedValue(undefined);
    deleteDocMock.mockResolvedValue(undefined);
    getDocMock.mockResolvedValue({ exists: () => false, data: () => undefined });
    getDocsMock.mockResolvedValue({
      empty: true,
      size: 0,
      docs: [],
      forEach: () => {}
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses JSON and Firebase Console JS config snippets and rejects invalid inputs", async () => {
    const { parseFirebaseConfigInput } = await import("../src/core/cloudSync");

    expect(parseFirebaseConfigInput("")).toBeNull();
    expect(parseFirebaseConfigInput("not a config")).toBeNull();
    expect(parseFirebaseConfigInput('{"apiKey":"only-one"}')).toBeNull();

    const jsSnippet = `
      const firebaseConfig = {
        // Firebase Console snippet
        apiKey: 'AIzaSyTestKey123',
        authDomain: 'malik-test.firebaseapp.com',
        projectId: 'malik-test',
        appId: '1:123456:web:abcdef',
      };
    `;
    const parsed = parseFirebaseConfigInput(jsSnippet);
    expect(parsed).toEqual({
      apiKey: "AIzaSyTestKey123",
      authDomain: "malik-test.firebaseapp.com",
      projectId: "malik-test",
      storageBucket: undefined,
      messagingSenderId: undefined,
      appId: "1:123456:web:abcdef"
    });
  });

  it("writes hub data, deletes, and syncable prefs to users/{uid}/... paths and strips undefined", async () => {
    const { cloudSync, getCloudFirestoreContext } = await import("../src/core/cloudSync");

    expect(getCloudFirestoreContext()).toBeNull();
    const saved = await cloudSync.saveConfig(VALID_CONFIG);
    expect(saved.ok).toBe(true);

    authStateCallback?.(MOCK_USER);
    await flushMicrotasks(15);

    expect(getCloudFirestoreContext()?.uid).toBe("uid-42");

    // Root user profile doc created at users/uid-42
    const profileCall = setDocMock.mock.calls.find((c) => c[0]?.path === "users/uid-42");
    expect(profileCall).toBeDefined();
    expect(profileCall?.[1]).toMatchObject({
      email: "30maliky@gmail.com",
      schemaVersion: 2
    });

    setDocMock.mockClear();

    // Hub write strips undefined values and targets users/uid-42/hubs/farsca
    cloudSync.notifyLocalAppDataWrite("farsca", "progress", {
      version: 1,
      extra: undefined,
      nested: { ok: true, missing: undefined }
    });
    await flushMicrotasks();

    expect(setDocMock).toHaveBeenCalledWith(
      expect.objectContaining({ path: "users/uid-42/hubs/farsca" }),
      expect.objectContaining({
        hub: "farsca",
        entries: { progress: { version: 1, nested: { ok: true } } }
      }),
      { merge: true }
    );

    // Hub delete uses deleteField() on users/uid-42/hubs/farsca
    setDocMock.mockClear();
    cloudSync.notifyLocalAppDataDelete("farsca", "progress");
    await flushMicrotasks();

    expect(setDocMock).toHaveBeenCalledWith(
      expect.objectContaining({ path: "users/uid-42/hubs/farsca" }),
      expect.objectContaining({
        entries: { progress: DELETE_FIELD_SENTINEL },
        entryTimestamps: { progress: DELETE_FIELD_SENTINEL }
      }),
      { merge: true }
    );

    // Syncable pref writes to users/uid-42/settings/ecosystem, non-syncable pref is ignored
    setDocMock.mockClear();
    cloudSync.notifyLocalPrefWrite("theme", "dark");
    cloudSync.notifyLocalPrefWrite("local-only-secret", "ignored");
    await flushMicrotasks();

    expect(setDocMock).toHaveBeenCalledTimes(1);
    expect(setDocMock).toHaveBeenCalledWith(
      expect.objectContaining({ path: "users/uid-42/settings/ecosystem" }),
      expect.objectContaining({
        preferences: { theme: "dark" }
      }),
      { merge: true }
    );
  });

  it("merges newer remote data into local cache and pushes newer local data to Firestore", async () => {
    const { cloudSync } = await import("../src/core/cloudSync");

    const now = Date.now();
    // Local has older farsca:progress and newer gym:workouts
    mockAppData.set("farsca:progress", {
      data: { score: 1 },
      updatedAt: new Date(now - 60_000).toISOString()
    });
    mockAppData.set("gym:workouts", {
      data: { total: 5 },
      updatedAt: new Date(now + 10_000).toISOString()
    });

    getDocsMock.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === "users/uid-42/hubs") {
        const docs = [
          {
            id: "farsca",
            data: () => ({
              hub: "farsca",
              entries: { progress: { score: 99 } },
              entryTimestamps: { progress: now },
              updatedAt: now
            })
          },
          {
            id: "gym",
            data: () => ({
              hub: "gym",
              entries: { workouts: { total: 2 } },
              entryTimestamps: { workouts: now - 30_000 },
              updatedAt: now - 30_000
            })
          }
        ];
        return {
          empty: false,
          size: docs.length,
          docs,
          forEach: (cb: (d: (typeof docs)[number]) => void) => docs.forEach(cb)
        };
      }
      return { empty: true, size: 0, docs: [], forEach: () => {} };
    });

    getDocMock.mockResolvedValue({
      exists: () => true,
      data: () => ({
        preferences: { theme: "light" },
        timestamps: { theme: now }
      })
    });

    const dataEvents: Array<{ appId: string; key: string }> = [];
    const prefEvents: Array<{ key: string; value: unknown }> = [];
    const onData = (e: Event) => dataEvents.push((e as CustomEvent).detail);
    const onPref = (e: Event) => prefEvents.push((e as CustomEvent).detail);
    window.addEventListener("malik:cloud-data-updated", onData);
    window.addEventListener("malik:cloud-pref-updated", onPref);

    await cloudSync.saveConfig(VALID_CONFIG);
    authStateCallback?.(MOCK_USER);

    await vi.waitFor(() => {
      expect(cloudSync.getState().status).toBe("synced");
    });

    window.removeEventListener("malik:cloud-data-updated", onData);
    window.removeEventListener("malik:cloud-pref-updated", onPref);

    // Remote newer farsca:progress pulled locally
    expect(mockAppData.get("farsca:progress")?.data).toEqual({ score: 99 });
    expect(dataEvents).toContainEqual({ appId: "farsca", key: "progress" });

    // Local newer gym:workouts pushed to users/uid-42/hubs/gym
    const gymPush = setDocMock.mock.calls.find((c) => c[0]?.path === "users/uid-42/hubs/gym");
    expect(gymPush).toBeDefined();
    expect(gymPush?.[1]).toMatchObject({
      hub: "gym",
      entries: { workouts: { total: 5 } }
    });

    // Remote pref pulled locally
    expect(mockPrefs.get("theme")).toBe("light");
    expect(prefEvents).toContainEqual({ key: "theme", value: "light" });
    expect(cloudSync.getState().status).toBe("synced");
  });

  it("queues writes while signed out / offline and flushes them upon sign-in", async () => {
    const { cloudSync } = await import("../src/core/cloudSync");

    // Write while unconfigured / signed out
    cloudSync.notifyLocalAppDataWrite("farsca", "offline-card", { reps: 2 });
    cloudSync.notifyLocalPrefWrite("theme", "dark");
    await flushMicrotasks();
    expect(setDocMock).not.toHaveBeenCalled();

    // Configure and sign in -> pending queue flushes automatically
    await cloudSync.saveConfig(VALID_CONFIG);
    authStateCallback?.(MOCK_USER);

    await vi.waitFor(() => {
      expect(cloudSync.getState().status).toBe("synced");
    });

    const hubFlush = setDocMock.mock.calls.find((c) => c[0]?.path === "users/uid-42/hubs/farsca");
    expect(hubFlush?.[1]).toMatchObject({
      entries: { "offline-card": { reps: 2 } }
    });

    const prefFlush = setDocMock.mock.calls.find((c) => c[0]?.path === "users/uid-42/settings/ecosystem");
    expect(prefFlush?.[1]).toMatchObject({
      preferences: { theme: "dark" }
    });
  });

  it("transitions to error state on write failure and retries queued writes on online event", async () => {
    const { cloudSync } = await import("../src/core/cloudSync");

    await cloudSync.saveConfig(VALID_CONFIG);
    authStateCallback?.(MOCK_USER);
    await vi.waitFor(() => {
      expect(cloudSync.getState().status).toBe("synced");
    });

    setDocMock.mockClear();
    setDocMock.mockRejectedValueOnce(new Error("Network unavailable"));

    cloudSync.notifyLocalAppDataWrite("gym", "session", { sets: 12 });
    await vi.waitFor(() => {
      expect(cloudSync.getState().status).toBe("error");
    });
    expect(cloudSync.getState().error).toContain("Network unavailable");

    // Network returns -> online event flushes the failed write
    setDocMock.mockResolvedValue(undefined);
    window.dispatchEvent(new Event("online"));

    await vi.waitFor(() => {
      expect(cloudSync.getState().status).toBe("synced");
    });

    const retryCall = setDocMock.mock.calls.find((c) => c[0]?.path === "users/uid-42/hubs/gym");
    expect(retryCall?.[1]).toMatchObject({
      entries: { session: { sets: 12 } }
    });
    expect(cloudSync.getState().status).toBe("synced");
  });

  it("handles invalid config save and signInWithGoogle before configuration", async () => {
    const { cloudSync } = await import("../src/core/cloudSync");

    const badSave = await cloudSync.saveConfig("invalid");
    expect(badSave.ok).toBe(false);
    expect(badSave.error).toBeTruthy();

    const noAuth = await cloudSync.signInWithGoogle();
    expect(noAuth.ok).toBe(false);
    expect(noAuth.error).toBeTruthy();
  });

  it("never pushes local CDN cache keys (*_cache_v*) to Firestore", async () => {
    const { cloudSync } = await import("../src/core/cloudSync");

    mockAppData.set("gym:catalogue_cache_v2", {
      data: { items: Array.from({ length: 10 }, (_, i) => ({ id: `ex-${i}` })) },
      updatedAt: new Date().toISOString()
    });
    mockAppData.set("gym:state", {
      data: { weeklyGoal: 4 },
      updatedAt: new Date().toISOString()
    });

    await cloudSync.saveConfig(VALID_CONFIG);
    authStateCallback?.(MOCK_USER);

    await vi.waitFor(() => {
      expect(cloudSync.getState().status).toBe("synced");
    });

    const gymPush = setDocMock.mock.calls.find((c) => c[0]?.path === "users/uid-42/hubs/gym");
    expect(gymPush).toBeDefined();
    expect(gymPush?.[1]?.entries).toHaveProperty("state");
    expect(gymPush?.[1]?.entries).not.toHaveProperty("catalogue_cache_v2");
  });

  it("does not resurrect offline-deleted keys during two-way sync", async () => {
    const { cloudSync } = await import("../src/core/cloudSync");
    const now = Date.now();

    // Delete key while offline/signed out -> persists tombstone
    cloudSync.notifyLocalAppDataDelete("gym", "old-routine");
    await flushMicrotasks();

    getDocsMock.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === "users/uid-42/hubs") {
        const docs = [
          {
            id: "gym",
            data: () => ({
              hub: "gym",
              entries: { "old-routine": { name: "Silinmiş Rutin" } },
              entryTimestamps: { "old-routine": now - 60_000 },
              updatedAt: now - 60_000
            })
          }
        ];
        return {
          empty: false,
          size: docs.length,
          docs,
          forEach: (cb: (d: (typeof docs)[number]) => void) => docs.forEach(cb)
        };
      }
      return { empty: true, size: 0, docs: [], forEach: () => {} };
    });

    await cloudSync.saveConfig(VALID_CONFIG);
    authStateCallback?.(MOCK_USER);

    await vi.waitFor(() => {
      expect(cloudSync.getState().status).toBe("synced");
    });

    expect(mockAppData.has("gym:old-routine")).toBe(false);
  });
});
