import { API_FILE_PREFIX } from "./constants";

/** HTTP isteklerine ait saf ayrıştırma yardımcıları (Electron/ağ/fs bağımsız). */

export type RangeResult =
  | { kind: "none" }
  | { kind: "partial"; start: number; end: number }
  | { kind: "unsatisfiable" };

/**
 * `Range` başlığını çözer. Başlık yoksa `none`; geçerli aralıkta `partial`; dosya dışına taşan
 * aralıkta `unsatisfiable` (416) döner. Biçimi tanınmayan başlıklar tüm dosya olarak ele alınır
 * (özgün davranış korunur).
 */
export function resolveByteRange(header: string | undefined, size: number): RangeResult {
  if (!header) return { kind: "none" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(header);
  const start = m && m[1] ? Number(m[1]) : 0;
  const end = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) return { kind: "unsatisfiable" };
  return { kind: "partial", start, end };
}

/**
 * `/api/file/<id>` yolundan öğe kimliğini çıkarır. Hatalı yüzde-kodlaması (ör. `%E0%A4%A`)
 * `URIError` fırlatıp ana süreci düşürmesin diye `null` döner.
 */
export function parseFileId(pathname: string): string | null {
  if (!pathname.startsWith(API_FILE_PREFIX)) return null;
  try {
    return decodeURIComponent(pathname.slice(API_FILE_PREFIX.length));
  } catch {
    return null;
  }
}

/** RFC 5987 `filename*` biçiminde indirme başlığı. */
export function buildContentDisposition(name: string): string {
  return `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export type TextPayloadResult = { ok: true; text: string } | { ok: false; reason: "empty" | "invalid" };

/** `{ "text": "..." }` JSON gövdesini çözer; boş metin `empty`, bozuk/uyumsuz JSON `invalid` olur. */
export function parseTextPayload(body: Buffer): TextPayloadResult {
  try {
    const parsed = JSON.parse(body.toString("utf-8")) as { text?: string };
    const text = (parsed.text || "").trim();
    if (!text) return { ok: false, reason: "empty" };
    return { ok: true, text };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
