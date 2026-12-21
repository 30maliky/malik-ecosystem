import type http from "node:http";
import { SSE_HEARTBEAT_MS } from "./constants";
import { broadcastStatus, publicItemsPayload } from "./status";
import { sseClients } from "./state";

/** Server-Sent Events canlı akışı (`GET /api/events`). */
export function handleEventsStream(req: http.IncomingMessage, res: http.ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive"
  });
  res.write(`data: ${JSON.stringify({ type: "items", items: publicItemsPayload() })}\n\n`);
  sseClients.add(res);
  broadcastStatus();

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, SSE_HEARTBEAT_MS);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
    broadcastStatus();
  });
}
