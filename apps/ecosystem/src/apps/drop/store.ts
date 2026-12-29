import { useSyncExternalStore } from "react";
import type { LocalDropStatus } from "@malik/shared";
import { ecosystemServices } from "../../core/services";

export interface SavedDropEndpoint {
  url: string;
  ip: string;
  port: number;
  pin: string;
  active: boolean;
  updatedAt: string;
}

export interface DropStartRequest {
  requestedAt: number;
  requestedBy: "mobile" | "web";
}

export interface DropStoreState {
  status: LocalDropStatus | null;
  savedEndpoint: SavedDropEndpoint | null;
  loading: boolean;
}

const STORAGE_APP_ID = "drop";
const STORAGE_ENDPOINT_KEY = "endpoint";
const STORAGE_START_REQ_KEY = "startRequest";
const STORAGE_STOP_REQ_KEY = "stopRequest";
const SIGNAL_FRESH_MS = 45_000;

let state: DropStoreState = {
  status: null,
  savedEndpoint: null,
  loading: false
};

const listeners = new Set<() => void>();
let initialized = false;
let lastHandledStartReqAt = 0;
let lastHandledStopReqAt = 0;

function emit() {
  for (const fn of listeners) fn();
}

function setState(patch: Partial<DropStoreState>) {
  state = { ...state, ...patch };
  emit();
}

async function loadSavedEndpoint() {
  const saved = await ecosystemServices.storage
    .read<SavedDropEndpoint>(STORAGE_APP_ID, STORAGE_ENDPOINT_KEY)
    .catch(() => null);
  if (saved && typeof saved.url === "string" && saved.url) {
    setState({ savedEndpoint: { ...saved, active: saved.active !== false } });
  }
}

async function persistEndpointFromStatus(status: LocalDropStatus) {
  if (!status.running || !status.url || !status.ip) return;
  const next: SavedDropEndpoint = {
    url: status.url,
    ip: status.ip,
    port: status.port,
    pin: status.pin,
    active: true,
    updatedAt: new Date().toISOString()
  };
  setState({ savedEndpoint: next });
  await ecosystemServices.storage
    .write(STORAGE_APP_ID, STORAGE_ENDPOINT_KEY, next)
    .catch(() => undefined);
}

async function markEndpointInactive() {
  const prev = state.savedEndpoint;
  if (!prev) return;
  const next: SavedDropEndpoint = {
    ...prev,
    active: false,
    updatedAt: new Date().toISOString()
  };
  setState({ savedEndpoint: next });
  await ecosystemServices.storage
    .write(STORAGE_APP_ID, STORAGE_ENDPOINT_KEY, next)
    .catch(() => undefined);
}

async function handleIncomingDesktopStartRequest() {
  if (!window.malikDesktop?.drop) return;
  const req = await ecosystemServices.storage
    .read<DropStartRequest>(STORAGE_APP_ID, STORAGE_START_REQ_KEY)
    .catch(() => null);
  if (!req || typeof req.requestedAt !== "number") return;
  if (req.requestedAt <= lastHandledStartReqAt) return;
  if (Date.now() - req.requestedAt > SIGNAL_FRESH_MS) return;

  lastHandledStartReqAt = req.requestedAt;
  if (state.status?.running) {
    await persistEndpointFromStatus(state.status);
    return;
  }
  await dropActions.start();
}

async function handleIncomingDesktopStopRequest() {
  if (!window.malikDesktop?.drop) return;
  const req = await ecosystemServices.storage
    .read<DropStartRequest>(STORAGE_APP_ID, STORAGE_STOP_REQ_KEY)
    .catch(() => null);
  if (!req || typeof req.requestedAt !== "number") return;
  if (req.requestedAt <= lastHandledStopReqAt) return;
  if (Date.now() - req.requestedAt > SIGNAL_FRESH_MS) return;

  lastHandledStopReqAt = req.requestedAt;
  if (state.status?.running) {
    await dropActions.stop();
  } else {
    await markEndpointInactive();
  }
}

export function ensureDropInitialized() {
  if (initialized) return;
  initialized = true;

  void loadSavedEndpoint();

  if (typeof window !== "undefined") {
    window.addEventListener("malik:cloud-data-updated", (ev: Event) => {
      const detail = (ev as CustomEvent<{ appId?: string; key?: string }>).detail;
      if (!detail?.appId || detail.appId === STORAGE_APP_ID) {
        if (detail?.key === STORAGE_START_REQ_KEY) {
          void handleIncomingDesktopStartRequest();
        } else if (detail?.key === STORAGE_STOP_REQ_KEY) {
          void handleIncomingDesktopStopRequest();
        } else {
          void loadSavedEndpoint();
          if (window.malikDesktop?.drop) {
            void handleIncomingDesktopStartRequest();
            void handleIncomingDesktopStopRequest();
          }
        }
      }
    });
  }

  if (window.malikDesktop?.drop) {
    window.malikDesktop.drop.onStatus((next) => {
      setState({ status: next });
      if (next.running && next.url) {
        void persistEndpointFromStatus(next);
      }
    });
    void window.malikDesktop.drop.getStatus().then((st) => {
      setState({ status: st });
      if (st.running && st.url) {
        void persistEndpointFromStatus(st);
      }
      void handleIncomingDesktopStartRequest();
    });
  }
}

export function subscribeDrop(listener: () => void): () => void {
  listeners.add(listener);
  ensureDropInitialized();
  return () => listeners.delete(listener);
}

export function getDropSnapshot(): DropStoreState {
  return state;
}

export function useDropStore(): DropStoreState {
  return useSyncExternalStore(subscribeDrop, getDropSnapshot, getDropSnapshot);
}

export const dropActions = {
  async start() {
    if (!window.malikDesktop?.drop) return null;
    setState({ loading: true });
    try {
      const st = await window.malikDesktop.drop.start();
      setState({ status: st, loading: false });
      await persistEndpointFromStatus(st);
      return st;
    } finally {
      setState({ loading: false });
    }
  },

  async stop() {
    if (!window.malikDesktop?.drop) return null;
    setState({ loading: true });
    try {
      const st = await window.malikDesktop.drop.stop();
      setState({ status: st, loading: false });
      await markEndpointInactive();
      return st;
    } finally {
      setState({ loading: false });
    }
  },

  /** Mobile/Web asks the user's running PC (even in system tray) to auto-start the LAN server. */
  async requestDesktopStart(source: "mobile" | "web" = "mobile") {
    const payload: DropStartRequest = {
      requestedAt: Date.now(),
      requestedBy: source
    };
    await ecosystemServices.storage
      .write(STORAGE_APP_ID, STORAGE_START_REQ_KEY, payload)
      .catch(() => undefined);
  },

  /** Mobile/Web asks the user's PC to stop the LAN server and disconnects cleanly. */
  async requestDesktopStop(source: "mobile" | "web" = "mobile") {
    const payload: DropStartRequest = {
      requestedAt: Date.now(),
      requestedBy: source
    };
    await markEndpointInactive();
    await ecosystemServices.storage
      .write(STORAGE_APP_ID, STORAGE_STOP_REQ_KEY, payload)
      .catch(() => undefined);
  },

  async addFiles(filePaths?: string[]) {
    if (!window.malikDesktop?.drop) return null;
    const st = await window.malikDesktop.drop.addFiles(filePaths);
    setState({ status: st });
    return st;
  },

  async sendText(text: string) {
    if (!window.malikDesktop?.drop) return null;
    const st = await window.malikDesktop.drop.sendText(text);
    setState({ status: st });
    return st;
  },

  async copyText(text: string) {
    if (window.malikDesktop?.drop) {
      await window.malikDesktop.drop.copyText(text);
      return;
    }
    await navigator.clipboard.writeText(text);
  },

  async removeItem(id: string) {
    if (!window.malikDesktop?.drop) return;
    const st = await window.malikDesktop.drop.removeItem(id);
    setState({ status: st });
  },

  async clearItems() {
    if (!window.malikDesktop?.drop) return;
    const st = await window.malikDesktop.drop.clearItems();
    setState({ status: st });
  },

  async chooseReceiveDir() {
    if (!window.malikDesktop?.drop) return;
    const st = await window.malikDesktop.drop.chooseReceiveDir();
    setState({ status: st });
  },

  async openReceiveDir() {
    if (!window.malikDesktop?.drop) return;
    await window.malikDesktop.drop.openReceiveDir();
  },

  async showInFolder(filePath: string) {
    if (!window.malikDesktop?.drop) return;
    await window.malikDesktop.drop.showInFolder(filePath);
  }
};
