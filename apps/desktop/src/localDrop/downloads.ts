import fs from "node:fs";
import type http from "node:http";
import { buildContentDisposition, parseFileId, resolveByteRange } from "./httpUtils";
import { guessMime } from "./mime";
import { state } from "./state";

/** PC → Telefon: Range destekli akışlı dosya indirme (`GET /api/file/<id>`). */
export function handleFileDownload(req: http.IncomingMessage, res: http.ServerResponse, urlObj: URL): void {
  const id = parseFileId(urlObj.pathname);
  const item = id === null ? undefined : state.items.find((i) => i.id === id && i.kind === "file" && i.filePath);
  if (!item || !item.filePath || !fs.existsSync(item.filePath)) {
    res.writeHead(404);
    res.end("Dosya bulunamadı");
    return;
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(item.filePath);
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end("Dosya bulunamadı");
      return;
    }
  } catch {
    res.writeHead(404);
    res.end("Dosya bulunamadı");
    return;
  }
  const mime = item.mimeType || guessMime(item.filePath);
  const disposition = buildContentDisposition(item.name);
  const range = resolveByteRange(req.headers.range, stat.size);

  if (range.kind === "unsatisfiable") {
    res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
    res.end();
    return;
  }

  if (range.kind === "partial") {
    const { start, end } = range;
    res.writeHead(206, {
      "Content-Type": mime,
      "Content-Length": end - start + 1,
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Disposition": disposition
    });
    const stream = fs.createReadStream(item.filePath, { start, end });
    stream.on("error", () => {
      if (!res.destroyed) res.destroy();
    });
    stream.pipe(res);
    return;
  }

  res.writeHead(200, {
    "Content-Type": mime,
    "Content-Length": stat.size,
    "Accept-Ranges": "bytes",
    "Content-Disposition": disposition
  });
  const stream = fs.createReadStream(item.filePath);
  stream.on("error", () => {
    if (!res.destroyed) res.destroy();
  });
  stream.pipe(res);
}
