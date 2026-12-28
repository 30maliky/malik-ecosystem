import { useSyncExternalStore } from "react";
import { defineVersionedSchema } from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import { getCachedMathContent, loadMathContent } from "./contentLoader";
import type { MathContentPayload, MathProgressState } from "./types";

const STORAGE_APP_ID = "math101";
const STORAGE_KEY = "progress";

function defaultProgress(): MathProgressState {
  return {
    schemaVersion: 1,
    solvedIds: [],
    flaggedIds: [],
    updatedAt: new Date(0).toISOString()
  };
}

const mathProgressSchema = defineVersionedSchema<MathProgressState>({
  currentVersion: 1,
  fallback: defaultProgress,
  parse(raw) {
    const solved = Array.isArray(raw.solvedIds)
      ? Array.from(new Set(raw.solvedIds.filter((n): n is number => typeof n === "number" && Number.isFinite(n))))
      : [];
    const flagged = Array.isArray(raw.flaggedIds)
      ? Array.from(new Set(raw.flaggedIds.filter((n): n is number => typeof n === "number" && Number.isFinite(n))))
      : [];
    return {
      schemaVersion: 1,
      solvedIds: solved,
      flaggedIds: flagged,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString()
    };
  }
});

export interface MathStoreSnapshot {
  ready: boolean;
  loadingContent: boolean;
  content: MathContentPayload | null;
  progress: MathProgressState;
}

let snapshot: MathStoreSnapshot = {
  ready: false,
  loadingContent: false,
  content: getCachedMathContent(),
  progress: defaultProgress()
};

const listeners = new Set<() => void>();
let bootstrapped = false;

function emit() {
  for (const fn of listeners) fn();
}

function setSnapshot(patch: Partial<MathStoreSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

async function saveProgress(next: MathProgressState): Promise<void> {
  const stamped: MathProgressState = {
    ...next,
    schemaVersion: 1,
    updatedAt: new Date().toISOString()
  };
  setSnapshot({ progress: stamped });
  await ecosystemServices.storage.write(STORAGE_APP_ID, STORAGE_KEY, stamped);
}

async function bootstrap(): Promise<void> {
  if (bootstrapped) return;
  bootstrapped = true;

  setSnapshot({ loadingContent: true });

  const [savedRaw, content] = await Promise.all([
    ecosystemServices.storage.read<unknown>(STORAGE_APP_ID, STORAGE_KEY).catch(() => null),
    loadMathContent(false).catch(() => null)
  ]);

  setSnapshot({
    ready: true,
    loadingContent: false,
    content,
    progress: mathProgressSchema.decode(savedRaw)
  });
}

if (typeof window !== "undefined") {
  window.addEventListener("malik:cloud-data-updated", (evt) => {
    const detail = (evt as CustomEvent<{ appId?: string; key?: string }>).detail;
    if (detail?.appId === STORAGE_APP_ID && detail?.key === STORAGE_KEY) {
      void ecosystemServices.storage
        .read<unknown>(STORAGE_APP_ID, STORAGE_KEY)
        .then((raw) => {
          if (raw) setSnapshot({ progress: mathProgressSchema.decode(raw) });
        })
        .catch(() => undefined);
    }
  });
}

export function useMathStore(): MathStoreSnapshot {
  if (!bootstrapped) void bootstrap();
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
    () => snapshot
  );
}

export const mathActions = {
  async toggleSolved(questionId: number): Promise<void> {
    const prev = snapshot.progress;
    const exists = prev.solvedIds.includes(questionId);
    const solvedIds = exists
      ? prev.solvedIds.filter((id) => id !== questionId)
      : [...prev.solvedIds, questionId];
    await saveProgress({ ...prev, solvedIds });
  },

  async toggleFlagged(questionId: number): Promise<void> {
    const prev = snapshot.progress;
    const exists = prev.flaggedIds.includes(questionId);
    const flaggedIds = exists
      ? prev.flaggedIds.filter((id) => id !== questionId)
      : [...prev.flaggedIds, questionId];
    await saveProgress({ ...prev, flaggedIds });
  },

  async resetProgress(): Promise<void> {
    await saveProgress(defaultProgress());
  },

  async refreshContent(): Promise<boolean> {
    setSnapshot({ loadingContent: true });
    const fresh = await loadMathContent(true).catch(() => null);
    setSnapshot({
      loadingContent: false,
      content: fresh ?? snapshot.content
    });
    return Boolean(fresh);
  }
};
