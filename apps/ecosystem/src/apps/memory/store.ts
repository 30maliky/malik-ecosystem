import { useSyncExternalStore } from "react";
import { ecosystemServices } from "../../core/services";
import { readNativeMobileClipboard, triggerNativeHaptic } from "../../lib/nativeBridge";
import { getClientRuntime } from "../../lib/runtime";

export type ClipKind = "link" | "code" | "text";
export type ClipSource = "desktop" | "mobile" | "web";

export interface ClipboardItem {
  id: string;
  text: string;
  pinned: boolean;
  source: ClipSource;
  createdAt: number;
  updatedAt: number;
}

export interface NoteTaskItem {
  id: string;
  text: string;
  done: boolean;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryVault {
  clips: ClipboardItem[];
  notes: NoteTaskItem[];
  updatedAt: number;
}

export interface MemoryState {
  vault: MemoryVault;
  hydrated: boolean;
  watchingDesktop: boolean;
  watchingMobile: boolean;
  shortcutLabel: string | null;
}

const HUB_ID = "memory";
const CLIPS_KEY = "clips";
const NOTES_KEY = "notes";
const LEGACY_VAULT_KEY = "vault";
const PREF_MOBILE_WATCH = "memory-mobile-watch";
const PREF_LAST_CAPTURED_CLIP = "memory-last-captured-clip";
const MAX_UNPINNED_CLIPS = 60;
const MAX_TEXT_LENGTH = 20_000;

let lastCapturedSystemClip: string | null = null;
let lastCapturedClipLoaded = false;

function emptyVault(): MemoryVault {
  return { clips: [], notes: [], updatedAt: 0 };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function classifyClip(text: string): ClipKind {
  const trimmed = text.trim();
  if (/^https?:\/\/\S+$/i.test(trimmed)) return "link";
  if (
    trimmed.includes("\n") &&
    (/^\s*(import|export|const|let|var|function|class|def|return|SELECT|CREATE|<[a-z])/im.test(
      trimmed
    ) ||
      /=>|[{};]{2,}|<\/[a-z]+>/i.test(trimmed))
  ) {
    return "code";
  }
  return "text";
}

function normalizeClips(raw: unknown): ClipboardItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (c): c is ClipboardItem =>
        Boolean(c) && typeof c.id === "string" && typeof c.text === "string" && c.text.trim().length > 0
    )
    .map((c) => ({
      id: c.id,
      text: c.text,
      pinned: Boolean(c.pinned),
      source: c.source === "desktop" || c.source === "mobile" || c.source === "web" ? c.source : "desktop",
      createdAt: typeof c.createdAt === "number" ? c.createdAt : Date.now(),
      updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : Date.now()
    }));
}

function normalizeNotes(raw: unknown): NoteTaskItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (n): n is NoteTaskItem =>
        Boolean(n) && typeof n.id === "string" && typeof n.text === "string" && n.text.trim().length > 0
    )
    .map((n) => ({
      id: n.id,
      text: n.text,
      done: Boolean(n.done),
      pinned: Boolean(n.pinned),
      createdAt: typeof n.createdAt === "number" ? n.createdAt : Date.now(),
      updatedAt: typeof n.updatedAt === "number" ? n.updatedAt : Date.now()
    }));
}

function normalizeVault(raw: unknown): MemoryVault {
  if (!raw || typeof raw !== "object") return emptyVault();
  const obj = raw as Partial<MemoryVault>;
  return {
    clips: normalizeClips(obj.clips),
    notes: normalizeNotes(obj.notes),
    updatedAt: typeof obj.updatedAt === "number" ? obj.updatedAt : 0
  };
}

function pruneClips(clips: ClipboardItem[]): ClipboardItem[] {
  const pinned = clips.filter((c) => c.pinned).sort((a, b) => b.updatedAt - a.updatedAt);
  const unpinned = clips
    .filter((c) => !c.pinned)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_UNPINNED_CLIPS);
  return [...pinned, ...unpinned];
}

let state: MemoryState = {
  vault: emptyVault(),
  hydrated: false,
  watchingDesktop: true,
  watchingMobile: true,
  shortcutLabel: null
};

const listeners = new Set<() => void>();
let booted = false;

function emit(): void {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<MemoryState>): void {
  state = { ...state, ...patch };
  emit();
}

async function writeStorageKey(key: string, payload: unknown): Promise<void> {
  if (window.malikDesktop?.isQuickMemoryWindow && window.malikDesktop.storage) {
    await window.malikDesktop.storage.write(HUB_ID, key, payload);
  } else {
    await ecosystemServices.storage.write(HUB_ID, key, payload);
  }
}

async function readStorageKey<T>(key: string): Promise<T | null> {
  if (window.malikDesktop?.isQuickMemoryWindow && window.malikDesktop.storage) {
    return window.malikDesktop.storage.read<T>(HUB_ID, key);
  }
  return ecosystemServices.storage.read<T>(HUB_ID, key);
}

async function persistClips(nextClips: ClipboardItem[]): Promise<void> {
  const pruned = pruneClips(nextClips);
  const now = Date.now();
  const stamped: MemoryVault = {
    ...state.vault,
    clips: pruned,
    updatedAt: now
  };
  setState({ vault: stamped, hydrated: true });
  try {
    await writeStorageKey(CLIPS_KEY, { items: pruned, updatedAt: now });
    void window.malikDesktop?.clipboard?.notifyVaultUpdated?.();
  } catch {
    // offline cache / cloud queue will retry
  }
}

async function persistNotes(nextNotes: NoteTaskItem[]): Promise<void> {
  const now = Date.now();
  const stamped: MemoryVault = {
    ...state.vault,
    notes: nextNotes,
    updatedAt: now
  };
  setState({ vault: stamped, hydrated: true });
  try {
    await writeStorageKey(NOTES_KEY, { items: nextNotes, updatedAt: now });
    void window.malikDesktop?.clipboard?.notifyVaultUpdated?.();
  } catch {
    // offline cache / cloud queue will retry
  }
}

function upsertClipInVault(
  vault: MemoryVault,
  text: string,
  source: ClipSource,
  ts = Date.now()
): MemoryVault | null {
  const trimmed = text.trim();
  if (!trimmed || text.length > MAX_TEXT_LENGTH) return null;

  const existing = vault.clips.find((c) => c.text === text);
  if (existing) {
    // Already top and recent — skip redundant write
    if (vault.clips[0]?.id === existing.id && Math.abs(ts - existing.updatedAt) < 1500) {
      return null;
    }
    const updated: ClipboardItem = { ...existing, updatedAt: ts, source };
    return {
      ...vault,
      clips: pruneClips([updated, ...vault.clips.filter((c) => c.id !== existing.id)])
    };
  }

  const created: ClipboardItem = {
    id: makeId("clip"),
    text,
    pinned: false,
    source,
    createdAt: ts,
    updatedAt: ts
  };
  return {
    ...vault,
    clips: pruneClips([created, ...vault.clips])
  };
}

export async function hydrateMemoryVault(): Promise<MemoryVault> {
  try {
    const [rawClips, rawNotes] = await Promise.all([
      readStorageKey<{ items?: ClipboardItem[]; updatedAt?: number }>(CLIPS_KEY),
      readStorageKey<{ items?: NoteTaskItem[]; updatedAt?: number }>(NOTES_KEY)
    ]);

    if (rawClips || rawNotes) {
      const clips = normalizeClips(rawClips?.items);
      const notes = normalizeNotes(rawNotes?.items);
      const updatedAt = Math.max(
        typeof rawClips?.updatedAt === "number" ? rawClips.updatedAt : 0,
        typeof rawNotes?.updatedAt === "number" ? rawNotes.updatedAt : 0
      );
      const loaded: MemoryVault = { clips, notes, updatedAt };
      setState({ vault: loaded, hydrated: true });
      return loaded;
    }

    // One-time seamless migration from legacy single-doc "vault" key -> split "clips" & "notes" keys
    const legacyRaw = await readStorageKey<MemoryVault>(LEGACY_VAULT_KEY);
    const loaded = normalizeVault(legacyRaw);
    setState({ vault: loaded, hydrated: true });
    if (loaded.clips.length > 0 || loaded.notes.length > 0) {
      const now = loaded.updatedAt || Date.now();
      void Promise.all([
        writeStorageKey(CLIPS_KEY, { items: pruneClips(loaded.clips), updatedAt: now }),
        writeStorageKey(NOTES_KEY, { items: loaded.notes, updatedAt: now })
      ]).catch(() => undefined);
    }
    return loaded;
  } catch {
    setState({ hydrated: true });
    return state.vault;
  }
}

export function bootMemoryRuntime(): () => void {
  if (booted) return () => undefined;
  booted = true;

  const runtime = getClientRuntime();
  const isQuickWin = Boolean(window.malikDesktop?.isQuickMemoryWindow);
  const cleanups: Array<() => void> = [];

  void hydrateMemoryVault().then(async () => {
    if (runtime.kind === "desktop" && window.malikDesktop?.clipboard) {
      try {
        const info = await window.malikDesktop.clipboard.getState();
        setState({
          watchingDesktop: info.watching,
          shortcutLabel: info.shortcut
        });
        // Main window merges any copies buffered before renderer booted (avoid duplicate writes from quickWin)
        if (!isQuickWin) {
          let next = state.vault;
          let changed = false;
          for (const entry of [...info.recentBuffer].reverse()) {
            const merged = upsertClipInVault(next, entry.text, "desktop", entry.ts);
            if (merged) {
              next = merged;
              changed = true;
            }
          }
          if (changed) {
            await persistClips(next.clips);
          }
        }
      } catch {
        // ignore bridge errors
      }
    } else if (runtime.kind === "mobile") {
      const savedMobileWatch = await ecosystemServices.db
        .getPref<boolean>(PREF_MOBILE_WATCH)
        .catch(() => null);
      const mobileWatchEnabled = savedMobileWatch !== false;
      setState({ watchingMobile: mobileWatchEnabled });
      if (mobileWatchEnabled) {
        void memoryActions.captureFromSystemClipboard(true);
      }
    }
  });

  // On Android/iOS, OS blocks background clipboard reads; auto-capture whenever user returns to Malik
  if (runtime.kind === "mobile") {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && state.watchingMobile) {
        void memoryActions.captureFromSystemClipboard(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));
  }

  // Live Electron clipboard watcher listener (main window persists & syncs to Firestore; quick window reflects live)
  if (runtime.kind === "desktop" && window.malikDesktop?.clipboard?.onChanged) {
    const unsubClip = window.malikDesktop.clipboard.onChanged((entry) => {
      const next = upsertClipInVault(state.vault, entry.text, "desktop", entry.ts);
      if (!next) return;
      if (isQuickWin) {
        setState({ vault: next, hydrated: true });
      } else {
        void persistClips(next.clips);
      }
    });
    cleanups.push(unsubClip);
  }

  // Sync watching toggle across main <-> quick window
  if (window.malikDesktop?.clipboard?.onWatchChanged) {
    const unsubWatch = window.malikDesktop.clipboard.onWatchChanged((watching) => {
      setState({ watchingDesktop: watching });
    });
    cleanups.push(unsubWatch);
  }

  // Cross-window SQLite vault sync (quick window edit -> main window re-hydrates; cloudSync push is handled by storage:external-write)
  if (window.malikDesktop?.clipboard?.onVaultUpdated) {
    const unsubVault = window.malikDesktop.clipboard.onVaultUpdated(() => {
      void hydrateMemoryVault();
    });
    cleanups.push(unsubVault);
  }

  // Reload clips/notes live whenever Firestore cloud sync applies remote changes
  const onCloudDataUpdated = (event: Event) => {
    const detail = (event as CustomEvent<{ appId?: string; key?: string }>).detail;
    if (detail?.appId && detail.appId !== HUB_ID) return;
    void hydrateMemoryVault().then(() => {
      if (!isQuickWin) {
        void window.malikDesktop?.clipboard?.notifyVaultUpdated?.();
      }
    });
  };
  window.addEventListener("malik:cloud-data-updated", onCloudDataUpdated);
  cleanups.push(() => window.removeEventListener("malik:cloud-data-updated", onCloudDataUpdated));

  return () => {
    for (const fn of cleanups) fn();
    booted = false;
  };
}

export const memoryActions = {
  async addClip(text: string, source?: ClipSource): Promise<boolean> {
    const resolvedSource: ClipSource =
      source ?? (getClientRuntime().kind === "desktop" ? "desktop" : getClientRuntime().kind === "mobile" ? "mobile" : "web");
    const next = upsertClipInVault(state.vault, text, resolvedSource);
    if (!next) return false;
    await persistClips(next.clips);
    return true;
  },

  async captureFromSystemClipboard(
    silent = false
  ): Promise<{ ok: boolean; added: boolean; empty?: boolean }> {
    try {
      let text = "";
      if (window.malikDesktop?.clipboard?.readText) {
        text = await window.malikDesktop.clipboard.readText();
      } else {
        const nativeText = await readNativeMobileClipboard();
        if (nativeText !== null) {
          text = nativeText;
        } else if (!silent && navigator.clipboard?.readText) {
          text = await navigator.clipboard.readText();
        }
      }
      if (!text.trim()) return { ok: true, added: false, empty: true };

      if (silent) {
        if (!lastCapturedClipLoaded) {
          lastCapturedClipLoaded = true;
          const saved = await ecosystemServices.db
            .getPref<string>(PREF_LAST_CAPTURED_CLIP)
            .catch(() => null);
          if (typeof saved === "string") lastCapturedSystemClip = saved;
        }
        // Skip re-adding the exact same OS clipboard text that was already captured (even if user deleted it from vault)
        if (lastCapturedSystemClip === text) {
          return { ok: true, added: false };
        }
      }

      lastCapturedSystemClip = text;
      lastCapturedClipLoaded = true;
      void ecosystemServices.db.setPref(PREF_LAST_CAPTURED_CLIP, text).catch(() => undefined);

      const added = await memoryActions.addClip(text);
      return { ok: true, added };
    } catch {
      return { ok: false, added: false };
    }
  },

  async copyClip(text: string): Promise<boolean> {
    try {
      if (window.malikDesktop?.clipboard?.writeText) {
        return await window.malikDesktop.clipboard.writeText(text);
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        triggerNativeHaptic();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  async togglePinClip(id: string): Promise<void> {
    const clips = state.vault.clips.map((c) =>
      c.id === id ? { ...c, pinned: !c.pinned } : c
    );
    await persistClips(clips);
  },

  async removeClip(id: string): Promise<void> {
    const clips = state.vault.clips.filter((c) => c.id !== id);
    await persistClips(clips);
  },

  async removeClips(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const clips = state.vault.clips.filter((c) => !idSet.has(c.id));
    await persistClips(clips);
  },

  async pinClips(ids: string[], pinned: boolean): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const clips = state.vault.clips.map((c) =>
      idSet.has(c.id) ? { ...c, pinned } : c
    );
    await persistClips(clips);
  },

  async clearUnpinnedClips(): Promise<void> {
    const clips = state.vault.clips.filter((c) => c.pinned);
    await persistClips(clips);
  },

  async clearAllClips(): Promise<void> {
    await persistClips([]);
  },

  async setWatchingDesktop(enabled: boolean): Promise<void> {
    setState({ watchingDesktop: enabled });
    if (window.malikDesktop?.clipboard?.setWatching) {
      await window.malikDesktop.clipboard.setWatching(enabled);
    }
  },

  async setWatchingMobile(enabled: boolean): Promise<void> {
    setState({ watchingMobile: enabled });
    await ecosystemServices.db.setPref(PREF_MOBILE_WATCH, enabled).catch(() => undefined);
    if (enabled) {
      void memoryActions.captureFromSystemClipboard(true);
    }
  },

  async promoteClipToNote(id: string): Promise<boolean> {
    const clip = state.vault.clips.find((c) => c.id === id);
    if (!clip) return false;
    await memoryActions.addNote(clip.text);
    return true;
  },

  async addNote(text: string): Promise<boolean> {
    const trimmed = text.trim();
    if (!trimmed) return false;
    const now = Date.now();
    const item: NoteTaskItem = {
      id: makeId("note"),
      text: trimmed,
      done: false,
      pinned: false,
      createdAt: now,
      updatedAt: now
    };
    await persistNotes([item, ...state.vault.notes]);
    return true;
  },

  async updateNoteText(id: string, text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) {
      await memoryActions.removeNote(id);
      return;
    }
    const notes = state.vault.notes.map((n) =>
      n.id === id ? { ...n, text: trimmed, updatedAt: Date.now() } : n
    );
    await persistNotes(notes);
  },

  async toggleNoteDone(id: string): Promise<void> {
    const notes = state.vault.notes.map((n) =>
      n.id === id ? { ...n, done: !n.done, updatedAt: Date.now() } : n
    );
    await persistNotes(notes);
  },

  async toggleNotePin(id: string): Promise<void> {
    const notes = state.vault.notes.map((n) =>
      n.id === id ? { ...n, pinned: !n.pinned, updatedAt: Date.now() } : n
    );
    await persistNotes(notes);
  },

  async removeNote(id: string): Promise<void> {
    const notes = state.vault.notes.filter((n) => n.id !== id);
    await persistNotes(notes);
  },

  async removeNotes(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const notes = state.vault.notes.filter((n) => !idSet.has(n.id));
    await persistNotes(notes);
  },

  async setNotesDone(ids: string[], done: boolean): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const now = Date.now();
    const notes = state.vault.notes.map((n) =>
      idSet.has(n.id) ? { ...n, done, updatedAt: now } : n
    );
    await persistNotes(notes);
  },

  async clearCompletedNotes(): Promise<void> {
    const notes = state.vault.notes.filter((n) => !n.done);
    await persistNotes(notes);
  },

  async clearAllNotes(): Promise<void> {
    await persistNotes([]);
  }
};

export function useMemoryStore(): MemoryState {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange);
      return () => {
        listeners.delete(onStoreChange);
      };
    },
    () => state,
    () => state
  );
}
