import http from "node:http";
import type { LocalDropStatus } from "@malik/shared";
import { CLIENT_SWEEP_INTERVAL_MS, DEFAULT_PORT, PORT_RETRY_COUNT } from "./constants";
import { ensureConfig } from "./config";
import { handleHttpRequest } from "./router";
import { clientTracker, sseClients, state } from "./state";
import { broadcastStatus, buildStatus } from "./status";

function listenOnAvailablePort(srv: http.Server, startPort: number): Promise<number> {
  return new Promise((resolve, reject) => {
    let attempt = startPort;
    const tryListen = () => {
      srv.once("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE" && attempt < startPort + PORT_RETRY_COUNT) {
          attempt += 1;
          tryListen();
        } else {
          reject(err);
        }
      });
      srv.listen(attempt, "0.0.0.0", () => {
        resolve(attempt);
      });
    };
    tryListen();
  });
}

export async function startLocalDropServer(): Promise<LocalDropStatus> {
  ensureConfig();
  if (state.server && state.server.listening) {
    return buildStatus();
  }

  const srv = http.createServer(handleHttpRequest);
  srv.headersTimeout = 30_000;
  srv.requestTimeout = 30 * 60 * 1000;

  try {
    state.port = await listenOnAvailablePort(srv, DEFAULT_PORT);
    state.server = srv;
    if (!state.clientSweepTimer) {
      state.clientSweepTimer = setInterval(() => {
        if (clientTracker.prune()) broadcastStatus();
      }, CLIENT_SWEEP_INTERVAL_MS);
    }
    broadcastStatus();
    return buildStatus();
  } catch (err) {
    return buildStatus(err instanceof Error ? err.message : "Yerel sunucu başlatılamadı.");
  }
}

export async function stopLocalDropServer(): Promise<LocalDropStatus> {
  if (state.clientSweepTimer) {
    clearInterval(state.clientSweepTimer);
    state.clientSweepTimer = null;
  }
  clientTracker.clear();
  for (const res of Array.from(sseClients)) {
    try {
      res.end();
    } catch {
      // ignore
    }
  }
  sseClients.clear();

  if (state.server) {
    const srv = state.server;
    state.server = null;
    if (typeof srv.closeAllConnections === "function") {
      srv.closeAllConnections();
    }
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
  broadcastStatus();
  return buildStatus();
}
