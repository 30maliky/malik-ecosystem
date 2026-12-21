import type http from "node:http";
import type { LocalDropStatus } from "@malik/shared";
import { ensureConfig } from "./config";
import { toPublicItems } from "./items";
import { detectLanIps, normalizeRemoteAddress } from "./network";
import { clientTracker, sseClients, state } from "./state";

export function getConnectedClientCount(): number {
  clientTracker.prune();
  return Math.max(sseClients.size, clientTracker.size);
}

export function buildStatus(error?: string): LocalDropStatus {
  ensureConfig();
  const ips = detectLanIps();
  const primaryIp = ips[0] ?? null;
  const running = Boolean(state.server && state.server.listening);
  const url = running && primaryIp ? `http://${primaryIp}:${state.port}/?pin=${state.pin}` : null;
  return {
    running,
    port: state.port,
    ip: primaryIp,
    ips,
    url,
    pin: state.pin,
    receiveDir: state.receiveDir,
    items: state.items,
    connectedClients: getConnectedClientCount(),
    ...(error ? { error } : {})
  };
}

export function publicItemsPayload() {
  return toPublicItems(state.items);
}

/** Durumu masaüstü penceresine (IPC) ve bağlı SSE istemcilerine yayınlar. */
export function broadcastStatus(): void {
  const status = buildStatus();
  const win = state.windowGetter?.();
  if (win && !win.isDestroyed()) {
    win.webContents.send("drop:status", status);
  }
  const sseData = `data: ${JSON.stringify({ type: "items", items: publicItemsPayload() })}\n\n`;
  for (const res of Array.from(sseClients)) {
    try {
      res.write(sseData);
    } catch {
      sseClients.delete(res);
    }
  }
}

/** İstemciyi aktif olarak işaretler; bağlı istemci sayısı değiştiyse durumu yayınlar. */
export function recordActiveClient(req: http.IncomingMessage): void {
  const key = normalizeRemoteAddress(req.socket?.remoteAddress);
  const prevCount = getConnectedClientCount();
  clientTracker.touch(key);
  if (getConnectedClientCount() !== prevCount) {
    broadcastStatus();
  }
}
