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

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB safety cap

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  if (res.headersSent) return;
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Telefon → PC: sıfır-RAM akışlı dosya yükleme (`POST /api/upload`). */
export function handleUpload(req: http.IncomingMessage, res: http.ServerResponse, urlObj: URL): void {
  ensureConfig();
  const contentLength = Number.parseInt(String(req.headers["content-length"] ?? "0"), 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES) {
    sendJson(res, 413, { ok: false, error: "Dosya boyutu izin verilen sınırı (2 GB) aşıyor." });
    req.resume();
    return;
  }

  const rawName = urlObj.searchParams.get("name") || String(req.headers["x-file-name"] || "dosya");
  const { fullPath, finalName } = resolveUniqueFilePath(state.receiveDir, rawName);
  const out = fs.createWriteStream(fullPath);
  let receivedBytes = 0;
  let aborted = false;

  const cleanupPartial = () => {
    aborted = true;
    req.unpipe(out);
    out.destroy();
    fs.unlink(fullPath, () => undefined);
  };

  req.on("data", (chunk: Buffer) => {
    if (aborted) return;
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_UPLOAD_BYTES) {
      cleanupPartial();
      sendJson(res, 413, { ok: false, error: "Dosya boyutu izin verilen sınırı (2 GB) aşıyor." });
    }
  });

  req.on("aborted", () => {
    cleanupPartial();
  });

  req.pipe(out);

  out.on("finish", () => {
    if (aborted) return;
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
    if (aborted) return;
    cleanupPartial();
    sendJson(res, 500, { ok: false, error: "Dosya yazılamadı" });
  });
}

/** Telefon → PC: anlık metin/link gönderimi (`POST /api/text`). */
export function handleTextPush(req: http.IncomingMessage, res: http.ServerResponse): void {
  const chunks: Buffer[] = [];
  let total = 0;
  let exceeded = false;

  req.on("data", (c: Buffer) => {
    if (exceeded) return;
    total += c.length;
    if (total > MAX_TEXT_BODY_BYTES) {
      exceeded = true;
      sendJson(res, 413, { ok: false, error: "Metin boyutu sınırı aşıldı" });
      req.destroy();
      return;
    }
    chunks.push(c);
  });

  req.on("end", () => {
    if (exceeded) return;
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
