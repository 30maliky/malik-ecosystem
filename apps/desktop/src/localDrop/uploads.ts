import fs from "node:fs";
import type http from "node:http";
import { MAX_TEXT_BODY_BYTES } from "./constants";
import { ensureConfig } from "./config";
import { parseTextPayload } from "./httpUtils";
import { buildFileItem, buildTextItem, prependItem } from "./items";
import { guessMime } from "./mime";
import { state } from "./state";
import { broadcastStatus } from "./status";
import { resolveUniqueFilePath } from "./storage";

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Telefon → PC: sıfır-RAM akışlı dosya yükleme (`POST /api/upload`). */
export function handleUpload(req: http.IncomingMessage, res: http.ServerResponse, urlObj: URL): void {
  ensureConfig();
  const rawName = urlObj.searchParams.get("name") || String(req.headers["x-file-name"] || "dosya");
  const { fullPath, finalName } = resolveUniqueFilePath(state.receiveDir, rawName);
  const out = fs.createWriteStream(fullPath);
  let receivedBytes = 0;

  req.on("data", (chunk: Buffer) => {
    receivedBytes += chunk.length;
  });

  req.pipe(out);

  out.on("finish", () => {
    const item = buildFileItem({
      idPrefix: "drop",
      direction: "device_to_pc",
      name: finalName,
      sizeBytes: receivedBytes,
      mimeType: guessMime(fullPath),
      filePath: fullPath,
      fromDevice: "Telefon / LAN"
    });
    state.items = prependItem(state.items, item);
    broadcastStatus();
    sendJson(res, 200, { ok: true, id: item.id, name: finalName, sizeBytes: receivedBytes });
  });

  out.on("error", () => {
    fs.unlink(fullPath, () => undefined);
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: "Dosya yazılamadı" });
    }
  });
}

/** Telefon → PC: anlık metin/link gönderimi (`POST /api/text`). */
export function handleTextPush(req: http.IncomingMessage, res: http.ServerResponse): void {
  const chunks: Buffer[] = [];
  let total = 0;
  req.on("data", (c: Buffer) => {
    total += c.length;
    if (total <= MAX_TEXT_BODY_BYTES) chunks.push(c);
  });
  req.on("end", () => {
    const parsed = parseTextPayload(Buffer.concat(chunks));
    if (!parsed.ok) {
      sendJson(res, 400, { ok: false, error: parsed.reason === "empty" ? "Boş metin" : "Geçersiz JSON" });
      return;
    }
    const item = buildTextItem({
      idPrefix: "txt",
      direction: "device_to_pc",
      text: parsed.text,
      fromDevice: "Telefon / LAN"
    });
    state.items = prependItem(state.items, item);
    broadcastStatus();
    sendJson(res, 200, { ok: true, id: item.id });
  });
}
