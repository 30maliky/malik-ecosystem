import { useSyncExternalStore } from "react";
import type { LocalDropStatus } from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import { buildLanBaseUrl } from "./lanGuard";

export interface SavedDropEndpoint {
  url: string;
  ip: string;
  port: number;
  pin: string;
  updatedAt: string;
}

export interface DropStoreState {
  status: LocalDropStatus | null;
  savedEndpoint: SavedDropEndpoint | null;
  loading: boolean;
}

const STORAGE_APP_ID = "drop";
const STORAGE_ENDPOINT_KEY = "endpoint";

let state: DropStoreState = {
  status: null,
  savedEndpoint: null,
  loading: false
};

const listeners = new Set<() => void>();
let initialized = false;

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
    setState({ savedEndpoint: saved });
  }
}

async function persistEndpointFromStatus(status: LocalDropStatus) {
  if (!status.running || !status.url || !status.ip) return;
  const next: SavedDropEndpoint = {
    url: status.url,
    ip: status.ip,
    port: status.port,
    pin: status.pin,
    updatedAt: new Date().toISOString()
  };
  setState({ savedEndpoint: next });
  await ecosystemServices.storage
    .write(STORAGE_APP_ID, STORAGE_ENDPOINT_KEY, next)
    .catch(() => undefined);
}

export function ensureDropInitialized() {
  if (initialized) return;
  initialized = true;

  void loadSavedEndpoint();

  if (typeof window !== "undefined") {
    window.addEventListener("malik:cloud-data-updated", (ev: Event) => {
      const detail = (ev as CustomEvent<{ appId?: string }>).detail;
      if (!detail?.appId || detail.appId === STORAGE_APP_ID) {
        void loadSavedEndpoint();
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
    const st = await window.malikDesktop.drop.stop();
    setState({ status: st });
    return st;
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
  },

  async saveManualEndpoint(ip: string, port: number, pin: string) {
    const cleanIp = ip.trim();
    const cleanPin = pin.trim();
    const baseUrl = buildLanBaseUrl(cleanIp, port);
    if (!baseUrl) return null;
    const url = `${baseUrl}/?pin=${encodeURIComponent(cleanPin)}`;
    const next: SavedDropEndpoint = {
      url,
      ip: cleanIp,
      port,
      pin: cleanPin,
      updatedAt: new Date().toISOString()
    };
    setState({ savedEndpoint: next });
    await ecosystemServices.storage
      .write(STORAGE_APP_ID, STORAGE_ENDPOINT_KEY, next)
      .catch(() => undefined);
    return next;
  }
};
