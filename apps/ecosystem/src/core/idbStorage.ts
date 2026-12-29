import type { StorageEntryMeta } from "@malik/shared";

/**
 * Local IndexedDB persistence layer used on Android/iOS (Capacitor) and Web/PWA
 * whenever the Desktop SQLite IPC bridge (`window.malikDesktop`) is not present.
 * Zero localStorage is used anywhere.
 */

const DB_NAME = "malik-ecosystem-local";
const DB_VERSION = 3;
const STORE_PREFS = "prefs";
const STORE_APP_DATA = "appData";
const STORE_CACHE = "cdnCache";
const IDX_APP_ID = "by_appId";

interface AppDataRecord {
  id: string;
  appId: string;
  key: string;
  value: unknown;
  updatedAt: string;
}

const memPrefs = new Map<string, unknown>();
const memAppData = new Map<string, AppDataRecord>();
const memCache = new Map<string, AppDataRecord>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PREFS)) {
          db.createObjectStore(STORE_PREFS);
        }
        if (!db.objectStoreNames.contains(STORE_APP_DATA)) {
          const store = db.createObjectStore(STORE_APP_DATA, { keyPath: "id" });
          store.createIndex(IDX_APP_ID, "appId", { unique: false });
        } else if (req.transaction) {
          const store = req.transaction.objectStore(STORE_APP_DATA);
          if (!store.indexNames.contains(IDX_APP_ID)) {
            store.createIndex(IDX_APP_ID, "appId", { unique: false });
          }
        }
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function makeId(appId: string, key: string): string {
  return `${appId}:${key}`;
}

export async function idbGetPref<T = unknown>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return (memPrefs.get(key) as T | undefined) ?? null;

  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_PREFS, "readonly");
      const req = tx.objectStore(STORE_PREFS).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve((memPrefs.get(key) as T | undefined) ?? null);
    } catch {
      resolve((memPrefs.get(key) as T | undefined) ?? null);
    }
  });
}

export async function idbSetPref(key: string, value: unknown): Promise<boolean> {
  memPrefs.set(key, value);
  const db = await openDb();
  if (!db) return true;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_PREFS, "readwrite");
      tx.objectStore(STORE_PREFS).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbReadAppData<T = unknown>(appId: string, key: string): Promise<T | null> {
  const id = makeId(appId, key);
  const db = await openDb();
  if (!db) return (memAppData.get(id)?.value as T | undefined) ?? null;

  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_APP_DATA, "readonly");
      const req = tx.objectStore(STORE_APP_DATA).get(id);
      req.onsuccess = () => {
        const rec = req.result as AppDataRecord | undefined;
        resolve((rec?.value as T | undefined) ?? null);
      };
      req.onerror = () => resolve((memAppData.get(id)?.value as T | undefined) ?? null);
    } catch {
      resolve((memAppData.get(id)?.value as T | undefined) ?? null);
    }
  });
}

export async function idbWriteAppData(
  appId: string,
  key: string,
  value: unknown,
  updatedAt?: string
): Promise<boolean> {
  const record: AppDataRecord = {
    id: makeId(appId, key),
    appId,
    key,
    value,
    updatedAt: updatedAt && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : new Date().toISOString()
  };
  memAppData.set(record.id, record);
  const db = await openDb();
  if (!db) return true;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_APP_DATA, "readwrite");
      tx.objectStore(STORE_APP_DATA).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbListAppData(appId: string): Promise<StorageEntryMeta[]> {
  const db = await openDb();
  if (!db) {
    const items: StorageEntryMeta[] = [];
    for (const rec of memAppData.values()) {
      if (rec.appId === appId) {
        items.push({
          key: rec.key,
          updatedAt: rec.updatedAt,
          sizeBytes: JSON.stringify(rec.value).length
        });
      }
    }
    return items;
  }

  return new Promise<StorageEntryMeta[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_APP_DATA, "readonly");
      const store = tx.objectStore(STORE_APP_DATA);
      const req = store.indexNames.contains(IDX_APP_ID)
        ? store.index(IDX_APP_ID).getAll(IDBKeyRange.only(appId))
        : store.getAll();
      req.onsuccess = () => {
        const all = (req.result as AppDataRecord[] | undefined) ?? [];
        resolve(
          all
            .filter((rec) => rec.appId === appId)
            .map((rec) => ({
              key: rec.key,
              updatedAt: rec.updatedAt,
              sizeBytes: JSON.stringify(rec.value).length
            }))
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbDeleteAppData(appId: string, key: string): Promise<boolean> {
  const id = makeId(appId, key);
  memAppData.delete(id);
  const db = await openDb();
  if (!db) return true;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_APP_DATA, "readwrite");
      tx.objectStore(STORE_APP_DATA).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Isolated local-only cache store for large CDN payloads (exercise catalogue, curriculum).
 * Never enumerated by cloudSync (`idbListAppData`), preventing Firestore 1 MiB limit crashes.
 */
export async function idbReadCache<T = unknown>(namespace: string, key: string): Promise<T | null> {
  const id = makeId(namespace, key);
  const db = await openDb();
  if (!db) return (memCache.get(id)?.value as T | undefined) ?? null;

  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_CACHE, "readonly");
      const req = tx.objectStore(STORE_CACHE).get(id);
      req.onsuccess = () => {
        const rec = req.result as AppDataRecord | undefined;
        resolve((rec?.value as T | undefined) ?? null);
      };
      req.onerror = () => resolve((memCache.get(id)?.value as T | undefined) ?? null);
    } catch {
      resolve((memCache.get(id)?.value as T | undefined) ?? null);
    }
  });
}

export async function idbWriteCache(namespace: string, key: string, value: unknown): Promise<boolean> {
  const record: AppDataRecord = {
    id: makeId(namespace, key),
    appId: namespace,
    key,
    value,
    updatedAt: new Date().toISOString()
  };
  memCache.set(record.id, record);
  const db = await openDb();
  if (!db) return true;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_CACHE, "readwrite");
      tx.objectStore(STORE_CACHE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDeleteCache(namespace: string, key: string): Promise<boolean> {
  const id = makeId(namespace, key);
  memCache.delete(id);
  const db = await openDb();
  if (!db) return true;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_CACHE, "readwrite");
      tx.objectStore(STORE_CACHE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
