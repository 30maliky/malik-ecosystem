import type http from "node:http";
import { SSE_HEARTBEAT_MS } from "./constants";
import { broadcastStatus, publicItemsPayload } from "./status";
import { sseClients } from "./state";

const MAX_SSE_CLIENTS = 20;

/** Server-Sent Events canlı akışı (`GET /api/events`). */
export function handleEventsStream(req: http.IncomingMessage, res: http.ServerResponse): void {
  if (sseClients.size >= MAX_SSE_CLIENTS) {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Çok fazla eşzamanlı canlı bağlantı." }));
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive"
  });
  res.write(`data: ${JSON.stringify({ type: "items", items: publicItemsPayload() })}\n\n`);
  sseClients.add(res);
  broadcastStatus();

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    sseClients.delete(res);
    broadcastStatus();
  };

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      cleanup();
    }
  }, SSE_HEARTBEAT_MS);

  req.on("close", cleanup);
  res.on("close", cleanup);
  res.on("error", cleanup);
}
