import type http from "node:http";
import type { BrowserWindow } from "electron";
import type { LocalDropItem } from "@malik/shared";
import { ClientTracker } from "./clients";
import { CLIENT_TTL_MS, DEFAULT_PORT } from "./constants";

/** Modüller arası paylaşılan değişken sunucu durumu (tek örnek). */
export const state: {
  server: http.Server | null;
  port: number;
  pin: string;
  receiveDir: string;
  items: LocalDropItem[];
  clientSweepTimer: ReturnType<typeof setInterval> | null;
  windowGetter: (() => BrowserWindow | null) | null;
} = {
  server: null,
  port: DEFAULT_PORT,
  pin: "",
  receiveDir: "",
  items: [],
  clientSweepTimer: null,
  windowGetter: null
};

export const sseClients = new Set<http.ServerResponse>();
export const clientTracker = new ClientTracker(CLIENT_TTL_MS);
